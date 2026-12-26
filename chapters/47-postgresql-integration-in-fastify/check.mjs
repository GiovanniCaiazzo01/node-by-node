import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const name = process.argv[2];
if (process.argv.length !== 3 || !name?.endsWith('.mjs') || !existsSync(resolve(name))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exit(2);
}
// Never create or drop a fixture on an unknown database.
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('Set the disposable Chapter 29 local PGHOST/PGPORT/PGUSER/PGDATABASE/PGPASSWORD first');
  process.exit(2);
}

let control;
let finishCandidatePool;
let candidatePoolEnd;
let app;
let created = false;
let fixturesReady = false;
try {
  const pg = await import('pg');
  const config = { max: 2, connectionTimeoutMillis: 2500, statement_timeout: 3000 };
  control = new pg.default.Pool(config);
  control.on('error', (error) => console.error('Control pool idle error:', error.message));
  const found = await control.query({
    text: 'SELECT 1 FROM pg_namespace WHERE nspname = $1',
    values: ['desk_ch47_lab'],
    query_timeout: 6_000,
  });
  assert.equal(found.rowCount, 0, 'fixture schema already exists: do not overwrite it');
  await control.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  created = true;

  fixturesReady = true;
  const { buildApp } = await import(pathToFileURL(resolve(name)).href);
  assert.equal(typeof buildApp, 'function');
  const pool = new pg.default.Pool(config);
  pool.on('error', (error) => console.error('Candidate pool idle error:', error.message));
  // Share one shutdown so the fallback can await a close already started by the app.
  const end = pool.end.bind(pool);
  finishCandidatePool = () => candidatePoolEnd ??= end();
  pool.end = (callback) => {
    const closing = finishCandidatePool();
    if (typeof callback !== 'function') return closing;
    closing.then(() => callback(), callback);
  };
  app = buildApp({ pool, ownerId: 1 });
  await app.ready();
  const patch = (id, status) => app.inject({ method: 'PATCH', url: `/tickets/${id}/status`, payload: { status } });
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/101' })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/103' })).statusCode, 404, 'do not read another owner');
  assert.equal((await patch(103, 'in_progress')).statusCode, 404, 'do not update another owner');
  assert.equal((await control.query('SELECT status FROM desk_ch47_lab.tickets WHERE id = 103')).rows[0].status, 'open');
  assert.equal((await patch(101, 'resolved')).statusCode, 409, 'cannot skip the workflow');
  assert.equal((await patch(101, 'in_progress')).statusCode, 200);
  assert.equal((await patch(101, 'in_progress')).statusCode, 409);
  assert.equal((await patch(102, 'in_progress')).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/nope' })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/999999999999999999999' })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/2147483648' })).statusCode, 400,
    'an ID beyond the PostgreSQL integer range is bad input, not a server error');
  assert.equal((await patch(102, 'unknown')).statusCode, 400);
  assert.equal((await control.query('SELECT count(*)::int AS total FROM desk_ch47_lab.ticket_events')).rows[0].total, 2);

  // Real PostgreSQL failure injection: the event insert must fail after the ticket UPDATE.
  await control.query("ALTER TABLE desk_ch47_lab.ticket_events ADD CONSTRAINT reject_resolved CHECK (new_status <> 'resolved')");
  const failed = await patch(102, 'resolved');
  assert.equal(failed.statusCode, 500, 'audit write should be rejected by PostgreSQL');
  assert.equal((await control.query('SELECT status FROM desk_ch47_lab.tickets WHERE id = 102')).rows[0].status,
    'in_progress', 'a transaction must roll back the preceding ticket UPDATE');
  assert.equal((await control.query('SELECT count(*)::int AS total FROM desk_ch47_lab.ticket_events')).rows[0].total, 2);
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: ${error.message}`);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  try {
    await app?.close();
    if (app && !process.exitCode) {
      assert.ok(candidatePoolEnd, 'the app must close its pool on shutdown');
    }
  }
  catch (error) { console.error('App close:', error.message); process.exitCode = 1; }
  try { await finishCandidatePool?.(); }
  catch (error) { console.error('Candidate pool close:', error.message); process.exitCode = 1; }
  if (created && control) {
    try { await control.query('DROP SCHEMA desk_ch47_lab CASCADE'); }
    catch (error) { console.error('Cleanup failed; remove the disposable fixture manually:', error.message); process.exitCode = 1; }
  }
  if (control) await control.end().catch((error) => { console.error('Control pool close:', error.message); process.exitCode = 1; });
}

if (!process.exitCode) {
  console.log('PASS: owner scope, conditional update, audit transaction and PostgreSQL rollback');
}
