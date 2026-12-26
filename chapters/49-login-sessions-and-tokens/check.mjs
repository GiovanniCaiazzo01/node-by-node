import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { hashPassword } from '../48-registration-and-password-security/password.mjs';
import { digestToken, SESSION_LIFETIME_MS } from './tokens.mjs';

const candidate = process.argv[2];
if (process.argv.length !== 3 || !candidate?.endsWith('.mjs') || !existsSync(resolve(candidate))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exit(2);
}
// The checker creates/drops its own schema. Refuse non-disposable PostgreSQL settings.
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Set the Chapter 29 disposable loopback PostgreSQL environment first');
  process.exit(2);
}

let pool;
let app;
let created = false;
let fixturesReady = false;
let nowMs = Date.UTC(2026, 10, 13);
const clock = () => nowMs;
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ max: 3, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  pool.on('error', error => console.error('Idle pool error:', error.message));
  const found = await pool.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch49_lab'],
    query_timeout: 6_000,
  });
  assert.equal(found.rowCount, 0, 'fixture schema already exists; refusing to overwrite');
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  created = true;
  const password = 'chapter forty nine passphrase';
  const passwordHash = await hashPassword(password);
  await pool.query('INSERT INTO desk_ch49_lab.users (email, password_hash) VALUES ($1, $2)',
    ['reader@example.test', passwordHash]);
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(candidate)).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp({ pool, now: clock });
  await app.ready();

  const postLogin = (email, givenPassword) => app.inject({
    method: 'POST', url: '/auth/login', payload: { email, password: givenPassword },
  });
  const getMe = token => app.inject({
    method: 'GET', url: '/auth/me', headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  const signOut = token => app.inject({
    method: 'POST', url: '/auth/logout', headers: { authorization: `Bearer ${token}` },
  });

  assert.equal((await postLogin('wrong@example.test', password)).statusCode, 401);
  const denied = await postLogin('reader@example.test', 'wrong testing passphrase');
  assert.equal(denied.statusCode, 401);
  assert.equal(denied.headers['www-authenticate'], 'Bearer', 'every 401 needs WWW-Authenticate: Bearer');
  assert.equal((await postLogin('invalid', password)).statusCode, 400);
  const malformed = await app.inject({ method: 'POST', url: '/auth/login',
    headers: { 'content-type': 'application/json' }, payload: '{invalid' });
  assert.equal(malformed.statusCode, 400, 'malformed JSON is a client error, not a server failure');
  assert.equal((await postLogin('reader@example.test', 'short')).statusCode, 400);
  const anonymous = await getMe();
  assert.equal(anonymous.statusCode, 401);
  assert.equal(anonymous.headers['www-authenticate'], 'Bearer', 'every 401 needs WWW-Authenticate: Bearer');
  assert.equal((await getMe('0'.repeat(64))).statusCode, 401);
  const first = await postLogin('  READER@example.test ', password);
  assert.equal(first.statusCode, 200, `valid login returned ${first.statusCode}`);
  assert.equal(first.headers['cache-control'], 'no-store');
  const firstBody = first.json();
  assert.deepEqual(Object.keys(firstBody).sort(), ['expiresAt', 'token']);
  assert.match(firstBody.token, /^[a-f0-9]{64}$/);
  assert.equal(Date.parse(firstBody.expiresAt), nowMs + SESSION_LIFETIME_MS);
  const second = await postLogin('reader@example.test', password);
  assert.equal(second.statusCode, 200);
  assert.notEqual(firstBody.token, second.json().token);
  const rows = await pool.query('SELECT token_digest, user_id FROM desk_ch49_lab.sessions');
  assert.equal(rows.rowCount, 2);
  assert.equal(rows.rows.some(row => row.token_digest === firstBody.token), false,
    'raw token must not be stored');
  assert.equal(rows.rows.some(row => row.token_digest === digestToken(firstBody.token)), true);
  assert.equal((await getMe(firstBody.token)).statusCode, 200);
  const me = await getMe(firstBody.token);
  assert.deepEqual(Object.keys(me.json()).sort(), ['email', 'id']);
  assert.equal(me.json().email, 'reader@example.test');
  assert.equal(me.headers['cache-control'], 'no-store');
  assert.equal((await app.inject({ method: 'GET', url: '/auth/me', headers: {
    authorization: `Bearer ${firstBody.token} extra`,
  } })).statusCode, 401);
  const logoutResponse = await signOut(firstBody.token);
  assert.equal(logoutResponse.statusCode, 204);
  assert.equal((await getMe(firstBody.token)).statusCode, 401,
    'logout must revoke the token, not merely return 204');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM desk_ch49_lab.sessions')).rows[0].n, 1,
    'logout must delete one session digest');
  assert.equal((await signOut(firstBody.token)).statusCode, 401);
  assert.equal((await getMe(second.json().token)).statusCode, 200,
    'revoking one session must not revoke another');
  nowMs += SESSION_LIFETIME_MS;
  assert.equal((await getMe(second.json().token)).statusCode, 401,
    'session must expire at the absolute boundary');
  assert.equal((await signOut(second.json().token)).statusCode, 401,
    'expired session must not be treated as authenticated');
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: ${error.message}`);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try { await app?.close(); }
  catch (error) { console.error('App close:', error.message); process.exitCode = 1; }
  if (created && pool) {
    try { await pool.query('DROP SCHEMA desk_ch49_lab CASCADE'); }
    catch (error) { console.error('Cleanup failed; inspect disposable schema manually:', error.message); process.exitCode = 1; }
  }
  if (pool) await pool.end().catch(error => { console.error('Pool close:', error.message); process.exitCode = 1; });
}

if (!process.exitCode) {
  console.log('PASS: Fastify login, digest storage, independent revocation, expiry and PostgreSQL cleanup');
}
