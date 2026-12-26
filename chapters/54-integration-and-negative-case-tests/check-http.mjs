import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { issueToken, SESSION_LIFETIME_MS } from '../49-login-sessions-and-tokens/tokens.mjs';

// Fail before loading dependencies or touching a database unless the caller names
// an existing local app module and the exact disposable Chapter 29 endpoint.
const filename = process.argv[2];
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(filename ?? '') ||
    !existsSync(resolve(filename))) {
  console.error('Usage: node check-http.mjs <existing-local-app.mjs>');
  process.exit(2);
}
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Only the disposable Chapter 29 PostgreSQL endpoint is permitted');
  process.exit(2);
}

let pool;
let app;
let createdSchema = false;
let completedAssertions = false;
let fixturesReady = false;
let nowMs = Date.UTC(2026, 10, 13, 10);
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({
    host: process.env.PGHOST, port: 55432, user: 'desk_local',
    database: 'support_desk', password: process.env.PGPASSWORD,
    max: 4, connectionTimeoutMillis: 2500, statement_timeout: 5000,
  });
  pool.on('error', error => console.error('Idle pool error:', error.message));
  const versionResult = await pool.query({ text: 'SHOW server_version_num', query_timeout: 6_000 });
  const version = Number(versionResult.rows[0].server_version_num);
  assert.ok(version >= 180000 && version < 190000, 'PostgreSQL 18 is required');
  const existing = await pool.query({
    text: "SELECT 1 FROM pg_namespace WHERE nspname = 'desk_ch54_lab'",
    query_timeout: 6_000,
  });
  assert.equal(existing.rowCount, 0, 'fixture schema exists: refusing to overwrite or remove it');
  await pool.query('CREATE SCHEMA desk_ch54_lab');
  createdSchema = true;
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  await pool.query(`INSERT INTO desk_ch54_lab.accounts(id, role)
    VALUES (1, 'user'), (2, 'user'), (9, 'admin'), (10, 'admin')`);
  const aliceId = (await pool.query(`INSERT INTO desk_ch54_lab.tickets
    (owner_id, title, description, internal_note)
    VALUES (1, 'Login help', 'Reset link failed', 'private A') RETURNING id`)).rows[0].id;
  const bobId = (await pool.query(`INSERT INTO desk_ch54_lab.tickets
    (owner_id, title, description, internal_note)
    VALUES (2, '100% upload', 'Capacity concern', 'private B') RETURNING id`)).rows[0].id;
  const tokens = new Map();
  for (const id of [1, 2, 9, 10]) {
    const issued = issueToken(nowMs);
    tokens.set(id, issued.token);
    await pool.query(`INSERT INTO desk_ch54_lab.sessions(token_digest, account_id, expires_at)
      VALUES ($1, $2, $3)`, [issued.digest, id, issued.expiresAt]);
  }
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(filename)).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp({ pool, now: () => nowMs });
  await app.ready();
  const request = (userId, method, url, payload, extraHeaders = {}) => app.inject({
    method, url,
    headers: { authorization: `Bearer ${tokens.get(userId)}`, ...extraHeaders },
    ...(payload === undefined ? {} : { payload }),
  });
  const snapshot = async () => (await pool.query(`SELECT id, owner_id, title, description,
    status, internal_note FROM desk_ch54_lab.tickets ORDER BY id`)).rows;
  const adminPatch = (id, ticketId, change) =>
    request(id, 'PATCH', `/admin/tickets/${ticketId}/status`, change);
  const advance = { expectedStatus: 'open', status: 'in_progress' };

  // A valid response alone is not evidence of intact authorization.
  for (const url of ['/tickets', '/admin/tickets']) {
    const anonymous = await app.inject({ method: 'GET', url });
    assert.equal(anonymous.statusCode, 401);
    assert.equal(anonymous.headers['www-authenticate'], 'Bearer');
    assert.equal((await app.inject({ method: 'GET', url,
      headers: { authorization: `Bearer ${'0'.repeat(64)}` } })).statusCode, 401);
  }
  const ownerRead = await request(1, 'GET', `/tickets/${aliceId}`);
  assert.equal(ownerRead.statusCode, 200);
  assert.deepEqual(Object.keys(ownerRead.json()).sort(), ['description', 'id', 'status', 'title']);
  assert.equal(ownerRead.headers['cache-control'], 'no-store');
  assert.deepEqual((await request(1, 'GET', '/tickets')).json().map(t => t.id), [aliceId]);
  const beforeDenied = await snapshot();
  assert.equal((await request(1, 'GET', `/tickets/${bobId}`, undefined,
    { 'x-user-role': 'admin', 'x-owner-id': '2' })).statusCode, 404);
  assert.equal((await request(1, 'PATCH', `/tickets/${bobId}`,
    { title: 'Hijacked' })).statusCode, 404);
  assert.equal((await request(1, 'DELETE', `/tickets/${bobId}`)).statusCode, 404);
  assert.equal((await request(1, 'POST', '/tickets',
    { title: 'Fake owner', description: 'Please help', ownerId: 2 })).statusCode, 400);
  assert.equal((await request(1, 'PATCH', `/tickets/${aliceId}`,
    { status: 'resolved' })).statusCode, 400);
  assert.equal((await request(1, 'GET', '/admin/tickets', undefined,
    { 'x-user-role': 'admin' })).statusCode, 403);
  assert.equal((await adminPatch(1, bobId, advance)).statusCode, 403);
  assert.deepEqual(await snapshot(), beforeDenied, 'denied/invalid HTTP actions changed stored tickets');

  const adminList = await request(9, 'GET', '/admin/tickets?limit=1');
  assert.equal(adminList.statusCode, 200);
  assert.deepEqual(adminList.json().tickets.map(t => t.id), [aliceId]);
  assert.equal(adminList.json().nextAfter, aliceId);
  assert.deepEqual(Object.keys(adminList.json().tickets[0]).sort(),
    ['description', 'id', 'ownerId', 'status', 'title']);
  assert.deepEqual((await request(9, 'GET',
    `/admin/tickets?limit=1&after=${aliceId}`)).json().tickets.map(t => t.id), [bobId]);
  assert.deepEqual((await request(9, 'GET', '/admin/tickets?q=100%25')).json().tickets
    .map(t => t.id), [bobId], 'percent should be searched literally');
  assert.equal((await request(9, 'GET', '/admin/tickets?ownerId=2')).statusCode, 400);

  // A self-service create must be visible to a different, admin-only route.
  const created = await request(1, 'POST', '/tickets', {
    title: 'Cannot reset password', description: 'Reset link is expired',
  });
  assert.equal(created.statusCode, 201);
  const newId = created.json().id;
  assert.deepEqual(Object.keys(created.json()).sort(), ['description', 'id', 'status', 'title']);
  assert.equal(created.json().status, 'open');
  assert.deepEqual((await request(9, 'GET', '/admin/tickets?limit=20')).json()
    .tickets.map(t => t.id), [aliceId, bobId, newId]);
  assert.equal((await adminPatch(9, newId, advance)).statusCode, 200);
  assert.equal((await request(1, 'GET', `/tickets/${newId}`)).json().status, 'in_progress');

  // These requests reach the same database concurrently through the pool.
  const update = { expectedStatus: 'in_progress', status: 'resolved' };
  const raced = await Promise.all([adminPatch(9, newId, update), adminPatch(10, newId, update)]);
  assert.deepEqual(raced.map(r => r.statusCode).sort(), [200, 409]);
  assert.equal((await request(1, 'GET', `/tickets/${newId}`)).json().status, 'resolved');
  const beforeStale = await snapshot();
  assert.equal((await adminPatch(10, newId, update)).statusCode, 409);
  assert.deepEqual(await snapshot(), beforeStale, 'stale retry mutated a resolved ticket');

  await pool.query(`UPDATE desk_ch54_lab.accounts SET role = 'user' WHERE id = 9`);
  const beforeDowngrade = await snapshot();
  assert.equal((await request(9, 'GET', '/admin/tickets')).statusCode, 403);
  assert.equal((await adminPatch(9, bobId, advance)).statusCode, 403);
  assert.equal((await request(10, 'GET', '/admin/tickets')).statusCode, 200);
  assert.deepEqual(await snapshot(), beforeDowngrade, 'role downgrade denial changed tickets');
  nowMs += SESSION_LIFETIME_MS;
  assert.equal((await request(1, 'GET', '/tickets')).statusCode, 401);
  assert.equal((await request(10, 'GET', '/admin/tickets')).statusCode, 401);
  assert.deepEqual(await snapshot(), beforeDowngrade, 'expired sessions changed tickets');
  completedAssertions = true;
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: Chapter 54 combined HTTP/PostgreSQL:`, error);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  if (app) {
    try { await app.close(); }
    catch (error) { console.error('App close failed:', error); process.exitCode = 1; }
  }
  if (createdSchema && pool) {
    try {
      await pool.query('DROP SCHEMA desk_ch54_lab CASCADE');
      const leftover = await pool.query(
        `SELECT 1 FROM pg_namespace WHERE nspname = 'desk_ch54_lab'`);
      assert.equal(leftover.rowCount, 0, 'fixture schema survives cleanup');
    } catch (error) { console.error('Schema cleanup failed:', error); process.exitCode = 1; }
  }
  if (pool) {
    try { await pool.end(); }
    catch (error) { console.error('Pool close failed:', error); process.exitCode = 1; }
  }
}
if (completedAssertions && !process.exitCode) {
  console.log('PASS: shared PostgreSQL, owner/admin HTTP boundaries, negative state checks and cleanup');
}
