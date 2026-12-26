import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { issueToken, SESSION_LIFETIME_MS } from '../49-login-sessions-and-tokens/tokens.mjs';

const filename = process.argv[2];
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(filename ?? '') ||
    !existsSync(resolve(filename))) {
  console.error('Usage: node check-http.mjs <existing-local-candidate.mjs>');
  process.exit(2);
}
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Only the disposable Chapter 29 PostgreSQL instance is permitted');
  process.exit(2);
}

let pool;
let app;
let created = false;
let passed = false;
let fixturesReady = false;
let nowMs = Date.UTC(2026, 10, 13, 9);
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ max: 4, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  pool.on('error', error => console.error('Idle pool error:', error.message));
  const version = await pool.query({ text: 'SHOW server_version_num', query_timeout: 6_000 });
  assert.ok(Number(version.rows[0].server_version_num) >= 180000 &&
    Number(version.rows[0].server_version_num) < 190000, 'PostgreSQL 18 is required');
  const existing = await pool.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch52_lab'],
    query_timeout: 6_000,
  });
  assert.equal(existing.rowCount, 0, 'fixture schema already exists: refusing to overwrite');
  await pool.query('CREATE SCHEMA desk_ch52_lab');
  created = true;
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  await pool.query(`INSERT INTO desk_ch52_lab.accounts(id, role)
    VALUES (1, 'user'), (2, 'user'), (9, 'admin'), (10, 'admin')`);
  await pool.query(`INSERT INTO desk_ch52_lab.tickets(id, owner_id, title, description, status, internal_note)
    VALUES (101, 1, 'Login fails', 'Cannot sign in', 'open', 'internal A'),
           (102, 2, '100% upload', 'Capacity', 'open', 'internal B'),
           (103, 1, 'name_check', 'Reproducing', 'in_progress', 'internal C'),
           (104, 2, 'Report!issue', 'Resolved', 'resolved', 'internal D'),
           (105, 2, 'Other issue', 'In queue', 'open', 'internal E')`);
  const tokens = new Map();
  for (const id of [1, 2, 9, 10]) {
    const token = issueToken(nowMs);
    tokens.set(id, token.token);
    await pool.query(`INSERT INTO desk_ch52_lab.sessions(token_digest, account_id, expires_at)
      VALUES ($1, $2, $3)`, [token.digest, id, token.expiresAt]);
  }
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(filename)).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp({ pool, now: () => nowMs });
  await app.ready();
  const request = (id, method, url, payload, moreHeaders = {}) => app.inject({
    method, url,
    headers: { authorization: `Bearer ${tokens.get(id)}`, ...moreHeaders },
    ...(payload === undefined ? {} : { payload }),
  });
  const list = (id, query = '') => request(id, 'GET', `/admin/tickets${query}`);
  const change = (id, ticket, body, moreHeaders) =>
    request(id, 'PATCH', `/admin/tickets/${ticket}/status`, body, moreHeaders);
  const advance = { expectedStatus: 'open', status: 'in_progress' };

  assert.equal((await app.inject({ method: 'GET', url: '/admin/tickets' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/tickets',
    headers: { authorization: `Bearer ${'0'.repeat(64)}` } })).statusCode, 401);
  assert.equal((await list(1)).statusCode, 403, 'a normal user listed other owners');
  assert.equal((await request(1, 'GET', '/admin/tickets', undefined, { 'x-user-role': 'admin' })).statusCode, 403);
  assert.equal((await change(1, 102, advance, { 'x-user-role': 'admin' })).statusCode, 403);
  assert.equal((await pool.query('SELECT status FROM desk_ch52_lab.tickets WHERE id = 102')).rows[0].status,
    'open', 'denied user operation changed a ticket');

  const first = await list(9, '?limit=2');
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers['cache-control'], 'no-store');
  assert.deepEqual(first.json().tickets.map(row => row.id), [101, 102]);
  assert.equal(first.json().nextAfter, 102);
  assert.deepEqual(Object.keys(first.json().tickets[0]).sort(),
    ['description', 'id', 'ownerId', 'status', 'title']);
  const second = await list(9, '?limit=2&after=102');
  assert.deepEqual(second.json().tickets.map(row => row.id), [103, 104]);
  assert.equal(second.json().nextAfter, 104);
  const third = await list(9, '?limit=2&after=104');
  assert.deepEqual(third.json().tickets.map(row => row.id), [105]);
  assert.equal(third.json().nextAfter, null);
  const q = async term => (await list(9, `?q=${encodeURIComponent(term)}`)).json().tickets.map(row => row.id);
  assert.deepEqual(await q('%'), [102], 'percent must be a literal');
  assert.deepEqual(await q('_'), [103], 'underscore must be a literal');
  assert.deepEqual(await q('!'), [104], 'escape character must be a literal');
  assert.deepEqual((await list(9, '?status=open&q=100%25')).json().tickets.map(row => row.id), [102]);
  assert.deepEqual(await q("' OR TRUE --"), [], 'text was treated as SQL');
  for (const query of ['?limit=0', '?limit=21', '?limit=2.5', '?limit=01',
    '?after=-1', '?after=2147483648', '?status=pending', '?q=%20%20', '?ownerId=1']) {
    assert.equal((await list(9, query)).statusCode, 400, `invalid filter passed: ${query}`);
  }
  assert.equal((await change(9, '0', advance)).statusCode, 400);
  assert.equal((await change(9, '2147483648', advance)).statusCode, 400);
  assert.equal((await change(9, 102, { expectedStatus: 'open', status: 'resolved' })).statusCode, 400);
  assert.equal((await change(9, 102, { ...advance, ownerId: 1 })).statusCode, 400);
  assert.equal((await change(9, 999, advance)).statusCode, 409);

  // Two distinct administrators hold the same old status. Exactly one may win.
  const results = await Promise.all([change(9, 101, advance), change(10, 101, advance)]);
  assert.deepEqual(results.map(result => result.statusCode).sort(), [200, 409],
    'stale second administrator update was accepted');
  const updated = await pool.query('SELECT status FROM desk_ch52_lab.tickets WHERE id = 101');
  assert.equal(updated.rows[0].status, 'in_progress');
  assert.equal((await change(9, 101, { expectedStatus: 'in_progress', status: 'resolved' })).statusCode, 200);
  assert.equal((await change(9, 101, advance)).statusCode, 409);
  assert.equal((await change(9, 104, { expectedStatus: 'resolved', status: 'open' })).statusCode, 400);

  await pool.query(`UPDATE desk_ch52_lab.accounts SET role = 'user' WHERE id = 9`);
  assert.equal((await list(9)).statusCode, 403, 'role downgrade not applied to active session');
  assert.equal((await change(9, 102, advance)).statusCode, 403);
  assert.equal((await list(10)).statusCode, 200);
  nowMs += SESSION_LIFETIME_MS;
  assert.equal((await list(10)).statusCode, 401, 'expired session accepted');
  passed = true;
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: Chapter 52 integration:`, error.message);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try { await app?.close(); }
  catch (error) { console.error('App cleanup failed:', error.message); process.exitCode = 1; }
  if (created && pool) {
    try { await pool.query('DROP SCHEMA desk_ch52_lab CASCADE'); }
    catch (error) { console.error('Schema cleanup failed:', error.message); process.exitCode = 1; }
  }
  if (pool) await pool.end().catch(error => {
    console.error('Pool cleanup failed:', error.message); process.exitCode = 1;
  });
}
if (passed && !process.exitCode) {
  console.log('PASS: session-backed admin search, literal filters, bounded pages, stale writes and cleanup');
}
