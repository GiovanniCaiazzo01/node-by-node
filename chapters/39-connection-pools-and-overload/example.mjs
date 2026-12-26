import { createAdmission, OverloadedError } from './admission.mjs';

async function runQuery(pool, ticketId) {
  const client = await pool.connect();
  // The pool stops listening once a client is checked out. Losing the
  // connection must reject the query, not crash the process.
  const onError = () => {};
  client.on('error', onError);
  let completed = false;
  try {
    // Intentionally slow, read-only SQL to make contention visible in a tiny lab.
    const { rows } = await client.query(
      'SELECT $1::integer AS ticket_id, pg_sleep(0.15)', [ticketId],
    );
    completed = true;
    return rows[0].ticket_id;
  } finally {
    client.removeListener('error', onError);
    client.release(!completed);
  }
}

let pool;
let ready = false;
try {
  if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
      process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
      process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
    throw new Error('Use the disposable Chapter 29 PostgreSQL settings from the guide');
  }
  const { default: pg } = await import('pg');
  pool = new pg.Pool({
    host: '127.0.0.1', port: 55432, user: 'desk_local', database: 'support_desk',
    password: process.env.PGPASSWORD, ssl: false,
    max: 2,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 1000,
    statement_timeout: 2000,
    query_timeout: 4000,
    application_name: 'node-by-node-ch39-example',
  });
  pool.on('error', () => console.error('An idle database connection failed'));
  await pool.query('SELECT 1');
  ready = true;

  const admission = createAdmission({ maxActive: 4, maxWaiting: 2 });
  // All submissions happen before the first query has finished.
  const submitted = Array.from({ length: 8 }, (_, i) =>
    admission.run(() => runQuery(pool, 101 + i)));
  console.log('Initial application slots:', admission.stats());
  console.log('Initial pool state:', {
    total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount,
  });
  const results = await Promise.allSettled(submitted);
  const complete = results.filter((r) => r.status === 'fulfilled').length;
  const rejected = results.filter((r) => r.status === 'rejected' &&
    r.reason instanceof OverloadedError).length;
  const failed = results.length - complete - rejected;
  console.log({ offered: results.length, complete, rejected, failed });
  if (failed || complete !== 6 || rejected !== 2) {
    throw new Error('Database query failed or unexpected admission result');
  }
} catch (error) {
  console.error(ready
    ? `FAIL: ${error.message}`
    : `SETUP: run npm ci and start the Chapter 29 PostgreSQL fixture. (${error.message})`);
  process.exitCode = ready ? 1 : 2;
} finally {
  try {
    await pool?.end();
  } catch (error) {
    console.error(`FAIL: PostgreSQL pool shutdown failed. (${error.message})`);
    process.exitCode = 1;
  }
}
