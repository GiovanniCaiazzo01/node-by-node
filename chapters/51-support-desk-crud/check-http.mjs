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
let fixturesReady = false;
let nowMs = Date.UTC(2026, 10, 13, 8);
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ max: 3, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  pool.on('error', error => console.error('Idle pool error:', error.message));
  const existing = await pool.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch51_lab'],
    query_timeout: 6_000,
  });
  assert.equal(existing.rowCount, 0, 'fixture schema already exists: refusing to overwrite');
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  created = true;
  await pool.query(`INSERT INTO desk_ch51_lab.accounts (id, role)
    VALUES (1, 'user'), (2, 'user'), (9, 'admin')`);
  const seed = await pool.query(`INSERT INTO desk_ch51_lab.tickets
    (owner_id, title, description, internal_note)
    VALUES (1, 'Login trouble', 'Cannot access account', 'private A'),
           (2, 'Billing issue', 'Invoice missing', 'private B') RETURNING id`);
  const [aliceId, bobId] = seed.rows.map(row => row.id);
  const tokens = new Map();
  for (const id of [1, 2, 9]) {
    const token = issueToken(nowMs);
    tokens.set(id, token.token);
    await pool.query(`INSERT INTO desk_ch51_lab.sessions (token_digest, account_id, expires_at)
      VALUES ($1, $2, $3)`, [token.digest, id, token.expiresAt]);
  }
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(filename)).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp({ pool, now: () => nowMs });
  await app.ready();
  const headers = id => ({ authorization: `Bearer ${tokens.get(id)}` });
  const request = (id, method, url, payload, extraHeaders = {}) => app.inject({
    method, url, headers: { ...headers(id), ...extraHeaders }, ...(payload === undefined ? {} : { payload }),
  });

  assert.equal((await app.inject({ method: 'GET', url: '/tickets' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets',
    headers: { authorization: `Bearer ${'0'.repeat(64)}` } })).statusCode, 401);
  const aList = await request(1, 'GET', '/tickets');
  assert.equal(aList.statusCode, 200);
  assert.equal(aList.headers['cache-control'], 'no-store');
  assert.deepEqual(aList.json().map(ticket => ticket.id), [aliceId]);
  assert.deepEqual((await request(2, 'GET', '/tickets')).json().map(ticket => ticket.id), [bobId]);
  assert.deepEqual(Object.keys((await request(1, 'GET', `/tickets/${aliceId}`)).json()).sort(),
    ['description', 'id', 'status', 'title']);
  assert.equal((await request(1, 'GET', `/tickets/${bobId}`, undefined, {
    'x-owner-id': '2', 'x-user-role': 'admin',
  })).statusCode, 404, 'cross-owner read must be denied');
  assert.equal((await request(9, 'GET', `/tickets/${bobId}`)).statusCode, 404,
    'Chapter 51 admin self-service must not become Chapter 52 global access');
  assert.equal((await request(1, 'PATCH', `/tickets/${bobId}`, { title: 'Hijacked' })).statusCode, 404);
  assert.equal((await request(1, 'DELETE', `/tickets/${bobId}`)).statusCode, 404);
  assert.equal((await pool.query('SELECT title FROM desk_ch51_lab.tickets WHERE id = $1',
    [bobId])).rows[0].title, 'Billing issue', 'denied writes changed another owner');

  assert.equal((await request(1, 'POST', '/tickets', { title: 'Valid', description: 'Valid', ownerId: 2 })).statusCode, 400);
  assert.equal((await request(1, 'POST', '/tickets', { title: 'Valid', description: 'Valid', status: 'resolved' })).statusCode, 400);
  assert.equal((await request(1, 'POST', '/tickets', { title: ' x ', description: 'Valid' })).statusCode, 400);
  const createdTicket = await request(1, 'POST', '/tickets', {
    title: ' Mobile login ', description: ' Login fails on tablet ',
  });
  assert.equal(createdTicket.statusCode, 201);
  assert.deepEqual(Object.keys(createdTicket.json()).sort(), ['description', 'id', 'status', 'title']);
  assert.equal(createdTicket.json().title, 'Mobile login');
  assert.equal(createdTicket.json().status, 'open');
  const newId = createdTicket.json().id;
  const stored = await pool.query('SELECT owner_id, status, internal_note FROM desk_ch51_lab.tickets WHERE id = $1', [newId]);
  assert.deepEqual([stored.rows[0].owner_id, stored.rows[0].status, stored.rows[0].internal_note], [1, 'open', '']);
  assert.deepEqual((await request(1, 'GET', '/tickets')).json().map(row => row.id), [aliceId, newId]);
  assert.equal((await request(1, 'PATCH', `/tickets/${newId}`, {})).statusCode, 400);
  assert.equal((await request(1, 'PATCH', `/tickets/${newId}`, { status: 'resolved' })).statusCode, 400);
  const edited = await request(1, 'PATCH', `/tickets/${newId}`, { description: 'Reproduced on desktop' });
  assert.equal(edited.statusCode, 200);
  assert.equal(edited.json().title, 'Mobile login', 'PATCH cleared the omitted title');
  assert.equal(edited.json().description, 'Reproduced on desktop');
  assert.equal((await request(1, 'GET', '/tickets/0')).statusCode, 400);
  assert.equal((await request(1, 'GET', '/tickets/9007199254740992')).statusCode, 400);
  assert.equal((await request(1, 'GET', '/tickets/2147483648')).statusCode, 400);
  assert.equal((await request(1, 'GET', '/tickets/999999')).statusCode, 404);
  assert.equal((await request(1, 'DELETE', `/tickets/${newId}`)).statusCode, 204);
  assert.equal((await request(1, 'DELETE', `/tickets/${newId}`)).statusCode, 404);
  assert.equal((await request(1, 'GET', `/tickets/${newId}`)).statusCode, 404);
  assert.equal((await request(2, 'GET', `/tickets/${bobId}`)).statusCode, 200);
  nowMs += SESSION_LIFETIME_MS;
  assert.equal((await request(1, 'GET', '/tickets')).statusCode, 401, 'expired session accepted');
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: Chapter 51 integration:`, error.message);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try { await app?.close(); }
  catch (error) { console.error('App cleanup failed:', error.message); process.exitCode = 1; }
  if (created && pool) {
    try { await pool.query('DROP SCHEMA desk_ch51_lab CASCADE'); }
    catch (error) { console.error('Schema cleanup failed:', error.message); process.exitCode = 1; }
  }
  if (pool) await pool.end().catch(error => {
    console.error('Pool cleanup failed:', error.message); process.exitCode = 1;
  });
}

if (!process.exitCode) {
  console.log('PASS: real session identity, owner-scoped PostgreSQL CRUD, HTTP denials and cleanup');
}
