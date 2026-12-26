import { lstat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const candidate = process.argv[2] ?? 'solution.mjs';
if (process.argv.length > 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(candidate)) {
  console.error('Usage: node check.mjs [starter.mjs|solution.mjs|unsafe-unbounded.mjs]');
  process.exit(2);
}
if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
    process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
    process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
  console.error('SETUP: use the disposable Chapter 29 PostgreSQL environment');
  process.exit(2);
}

let pool;
let ready = false;
let report;
const borrowed = new Set();
try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({
    host: '127.0.0.1', port: 55432, user: 'desk_local', database: 'support_desk',
    password: process.env.PGPASSWORD, ssl: false,
    max: 2,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 0,
    statement_timeout: 2000,
    query_timeout: 4000,
    application_name: 'node-by-node-ch39-check',
  });
  pool.on('error', () => console.error('An idle database connection failed'));
  pool.on('acquire', client => borrowed.add(client));
  pool.on('release', (_error, client) => borrowed.delete(client));

  await pool.query('SELECT 1');
  ready = true;

  const file = new URL(`./${candidate}`, import.meta.url);
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('Invalid candidate file');
  const { createDispatcher } = await import(file.href);
  if (typeof createDispatcher !== 'function') throw new Error('Missing createDispatcher export');

  const dispatcher = createDispatcher(pool);
  const ids = [101, 102, 103, 104, 105, 106];
  const pending = Promise.allSettled(ids.map(async id => dispatcher.read(id)));
  const atBurst = dispatcher.stats();
  const poolQueueAtBurst = pool.waitingCount;
  const outcomes = await pending;
  const complete = outcomes.flatMap((outcome, i) => outcome.status === 'fulfilled' ? [ids[i]] : []);
  const rejected = outcomes.filter(outcome => outcome.status === 'rejected' &&
    outcome.reason?.name === 'OverloadedError').length;
  assert.deepEqual(atBurst, { active: 3, waiting: 1 }, 'admit three active requests and one waiter');
  assert.equal(borrowed.size, 0, 'return every PostgreSQL client after the burst');
  assert.deepEqual(complete, [101, 102, 103, 104]);
  for (let i = 0; i < 4; i++) assert.equal(outcomes[i].value, ids[i]);
  assert.equal(rejected, 2);
  assert.deepEqual(dispatcher.stats(), { active: 0, waiting: 0 });
  assert.equal(pool.waitingCount, 0);
  assert.ok(pool.totalCount <= 2);

  // Force a real SQL error on either session, using a valid ticket ID.
  const clients = [];
  try {
    clients.push(await pool.connect());
    clients.push(await pool.connect());
    for (const client of clients) await client.query("SET statement_timeout = '20ms'");
  } finally {
    for (const client of clients) client.release();
  }
  await assert.rejects(() => dispatcher.read(107), { code: '57014' }, 'propagate the PostgreSQL statement timeout');
  assert.equal(borrowed.size, 0, 'return the PostgreSQL client after a failed query');
  assert.deepEqual(dispatcher.stats(), { active: 0, waiting: 0 });
  assert.equal(pool.waitingCount, 0);
  report = `PASS: admitted 4, overloaded 2; pool burst waiters ${poolQueueAtBurst}; timeout propagated and all slots released.`;
} catch (error) {
  if (ready) {
    console.error('FAIL:', error instanceof assert.AssertionError ? error.message : 'candidate check did not pass');
  } else {
    console.error('SETUP: install pg with npm ci and check the disposable PostgreSQL service and password');
  }
  process.exitCode = ready ? 1 : 2;
} finally {
  if (pool) {
    // A candidate can forget release(). Discard its borrowed clients before draining.
    for (const client of borrowed) client.release(true);
    await pool.end();
  }
}
if (report) console.log(report);
