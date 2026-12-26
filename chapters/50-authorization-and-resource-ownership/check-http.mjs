import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { issueToken } from '../49-login-sessions-and-tokens/tokens.mjs';

const filename = process.argv[2];
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(filename ?? '') ||
    !existsSync(resolve(filename))) {
  console.error('Usage: node check-http.mjs <existing-local-candidate.mjs>');
  process.exit(2);
}
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Set the disposable Chapter 29 PostgreSQL environment; refusing other databases');
  process.exit(2);
}

let pool;
let app;
let created = false;
let fixturesReady = false;
let nowMs = Date.UTC(2026, 10, 13, 6);
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ max: 3, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  pool.on('error', err => console.error('Idle pool error:', err.message));
  const found = await pool.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch50_lab'],
    query_timeout: 6_000,
  });
  assert.equal(found.rowCount, 0, 'schema already exists: refusing to overwrite');
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  created = true;
  await pool.query(`INSERT INTO desk_ch50_lab.accounts (id, role)
    VALUES (1, 'user'), (2, 'user'), (9, 'admin')`);
  await pool.query(`INSERT INTO desk_ch50_lab.tickets (id, owner_id, title, status, internal_note)
    VALUES (101, 1, 'Cannot sign in', 'open', 'secret 101'),
           (202, 2, 'Invoice issue', 'open', 'secret 202')`);
  const tokens = new Map();
  for (const id of [1, 2, 9]) {
    const token = issueToken(nowMs);
    tokens.set(id, token.token);
    await pool.query(`INSERT INTO desk_ch50_lab.sessions (token_digest, account_id, expires_at)
      VALUES ($1, $2, $3)`, [token.digest, id, token.expiresAt]);
  }
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(filename)).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp({ pool, now: () => nowMs });
  await app.ready();
  const headers = id => ({ authorization: `Bearer ${tokens.get(id)}` });
  const read = (id, ticketId, extra = {}) => app.inject({
    method: 'GET', url: `/tickets/${ticketId}`, headers: { ...headers(id), ...extra },
  });
  const rename = (id, ticketId, title) => app.inject({
    method: 'PATCH', url: `/tickets/${ticketId}/title`,
    headers: headers(id), payload: { title },
  });
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/101' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/101', headers: {
    authorization: `Bearer ${'0'.repeat(64)}`,
  } })).statusCode, 401);
  assert.equal((await app.inject({ method: 'PATCH', url: '/tickets/101/title', payload: {} })).statusCode, 401,
    'a missing session must be refused before the body is validated');
  assert.equal((await read(1, 101)).statusCode, 200);
  const own = await read(1, 101);
  assert.deepEqual(Object.keys(own.json()).sort(), ['id', 'status', 'title']);
  assert.equal(own.headers['cache-control'], 'no-store');
  assert.equal((await read(1, 202, { 'x-user-role': 'admin' })).statusCode, 404,
    'an untrusted admin header must not grant another owner read permission');
  assert.equal((await rename(1, 202, 'Stolen invoice')).statusCode, 404,
    'regular user must not rename another owner ticket');
  assert.equal((await pool.query('SELECT title FROM desk_ch50_lab.tickets WHERE id = 202')).rows[0].title,
    'Invoice issue', 'denied write changed stored data');
  assert.equal((await read(2, 202)).statusCode, 200);
  assert.equal((await rename(1, 101, 'Login is fixed')).statusCode, 200);
  assert.equal((await read(1, 101)).json().title, 'Login is fixed');
  assert.equal((await read(9, 202)).statusCode, 200);
  assert.equal((await rename(9, 202, 'Admin reviewed invoice')).statusCode, 200);
  assert.equal((await read(2, 202)).json().title, 'Admin reviewed invoice');
  // A role is read afresh on each request; a previously valid token does not fix privileges.
  await pool.query("UPDATE desk_ch50_lab.accounts SET role = 'user' WHERE id = 9");
  assert.equal((await read(9, 202)).statusCode, 404,
    'downgrading an admin must remove cross-owner access on the next request');
  assert.equal((await rename(9, 202, 'Stolen after downgrade')).statusCode, 404);
  assert.equal((await read(1, '2147483647')).statusCode, 404, 'in-range missing ID');
  assert.equal((await read(1, '2147483648')).statusCode, 400, 'int4 overflow must fail before SQL');
  assert.equal((await rename(1, '2147483648', 'Valid title')).statusCode, 400);
  assert.equal((await read(1, 'nope')).statusCode, 400);
  assert.equal((await read(1, '99999999999999999999')).statusCode, 400);
  assert.equal((await rename(1, 101, 'x')).statusCode, 400);
  const ticketSql = 'SELECT id, owner_id, title, status, internal_note FROM desk_ch50_lab.tickets WHERE id = $1';
  const { rows: [before] } = await pool.query(ticketSql, [101]);
  const invalidPatch = await app.inject({
    method: 'PATCH', url: '/tickets/101/title', headers: headers(1),
    payload: { title: 'Allowed', role: 'admin' },
  });
  const { rows: [after] } = await pool.query(ticketSql, [101]);
  assert.deepEqual({ status: invalidPatch.statusCode, ticket: after }, { status: 400, ticket: before },
    'PATCH with an extra field must return 400 and leave the stored ticket unchanged');
  nowMs += 15 * 60 * 1000;
  assert.equal((await read(1, 101)).statusCode, 401, 'expired session must not be accepted');
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: Chapter 50 integration:`, error.message);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try { await app?.close(); }
  catch (error) { console.error('App cleanup failed:', error.message); process.exitCode = 1; }
  if (created && pool) {
    try { await pool.query('DROP SCHEMA desk_ch50_lab CASCADE'); }
    catch (error) { console.error('Schema cleanup failed:', error.message); process.exitCode = 1; }
  }
  if (pool) await pool.end().catch(error => {
    console.error('Pool cleanup:', error.message); process.exitCode = 1;
  });
}

if (!process.exitCode) {
  console.log('PASS: real sessions, owner SQL, admin downgrade, HTTP validation and cleanup');
}
