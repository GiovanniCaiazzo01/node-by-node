import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyPassword } from './password.mjs';

const name = process.argv[2];
if (process.argv.length !== 3 || !name?.endsWith('.mjs') || !existsSync(resolve(name))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exit(2);
}
// Reject external databases before the first connection or any destructive SQL.
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Use only the disposable Chapter 29 local PostgreSQL environment');
  process.exit(2);
}

let pool;
let app;
let created = false;
let fixturesReady = false;
try {
  const pg = await import('pg');
  pool = new pg.default.Pool({ max: 4, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  pool.on('error', error => console.error('Idle PostgreSQL pool error:', error.message));
  const existing = await pool.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch48_lab'],
    query_timeout: 6_000,
  });
  assert.equal(existing.rowCount, 0, 'fixture schema already exists; refusing to overwrite');
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  created = true;
  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(name)).href);
  assert.equal(typeof buildApp, 'function');
  app = buildApp({ pool });
  await app.ready();
  const post = (email, password) => app.inject({ method: 'POST', url: '/users/register', payload: { email, password } });
  const password = 'valid unique passphrase 2026';
  const first = await post('  HELLO@example.test ', password);
  assert.equal(first.statusCode, 201, `first registration: ${first.statusCode}`);
  assert.equal(first.json().email, 'hello@example.test');
  assert.equal(Number.isInteger(first.json().id), true);
  assert.deepEqual(Object.keys(first.json()).sort(), ['email', 'id']);
  const stored = await pool.query('SELECT email, password_hash FROM desk_ch48_lab.users WHERE email = $1', ['hello@example.test']);
  assert.equal(stored.rowCount, 1);
  assert.match(stored.rows[0].password_hash, /^scrypt-v1\$131072\$8\$1\$/, 'never store plaintext or fast hashes');
  assert.equal(await verifyPassword(password, stored.rows[0].password_hash), true);
  assert.equal(await verifyPassword('incorrect unique passphrase 2026', stored.rows[0].password_hash), false);
  assert.equal((await post('hello@example.test', password)).statusCode, 409, 'duplicate registration must not create a second user');
  const second = await post('second@example.test', password);
  assert.equal(second.statusCode, 201);
  const other = await pool.query('SELECT password_hash FROM desk_ch48_lab.users WHERE email = $1', ['second@example.test']);
  assert.notEqual(other.rows[0].password_hash, stored.rows[0].password_hash, 'salts must differ');
  assert.equal((await post('invalid-email', password)).statusCode, 400);
  assert.equal((await post('short@example.test', 'short')).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: '/users/register', payload: { email: 'missing@example.test' } })).statusCode, 400);
  const racing = await Promise.all([
    post('RACE@example.test', 'first concurrent password 2026'),
    post('race@example.test', 'second concurrent password 2026'),
  ]);
  assert.deepEqual(racing.map(response => response.statusCode).sort(), [201, 409], 'unique constraint must arbitrate concurrency');
  const race = await pool.query('SELECT password_hash FROM desk_ch48_lab.users WHERE email = $1', ['race@example.test']);
  assert.equal(race.rowCount, 1);
  const accepted = await Promise.all([
    verifyPassword('first concurrent password 2026', race.rows[0].password_hash),
    verifyPassword('second concurrent password 2026', race.rows[0].password_hash),
  ]);
  assert.equal(accepted.filter(Boolean).length, 1, 'one winner is stored, not both');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM desk_ch48_lab.users')).rows[0].n, 3);
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: ${error.message}`);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try { await app?.close(); }
  catch (error) { console.error('App close:', error.message); process.exitCode = 1; }
  if (created && pool) {
    try { await pool.query('DROP SCHEMA desk_ch48_lab CASCADE'); }
    catch (error) { console.error('Cleanup failed: inspect disposable schema manually:', error.message); process.exitCode = 1; }
  }
  if (pool) await pool.end().catch(error => { console.error('Pool close:', error.message); process.exitCode = 1; });
}

if (!process.exitCode) {
  console.log('PASS: registration, salted password hashes and PostgreSQL uniqueness');
}
