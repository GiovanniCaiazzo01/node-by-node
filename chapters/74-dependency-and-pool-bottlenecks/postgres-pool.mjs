import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createGate, OverloadedError } from './gate.mjs';
import { summarizePressure } from './report.mjs';

const offered = 6;
const admitted = 4;
const delaySeconds = 0.045;

class SetupError extends Error {}

async function measureBurst(Pool, capacity, password) {
  const pool = new Pool({
    host: '127.0.0.1', port: 55432, user: 'desk_local', database: 'support_desk', password, ssl: false,
    max: capacity, connectionTimeoutMillis: 3000, statement_timeout: 2000, query_timeout: 4000,
    application_name: 'node-by-node-ch74',
  });
  pool.on('error', error => console.error('Idle database connection failed:', error.code ?? error.message));
  const gate = createGate({ maxActive: admitted, maxQueued: 0 });

  try {
    // Hold all checkouts until the pool has opened every connection.
    const warmup = await Promise.allSettled(Array.from({ length: capacity }, () => pool.connect()));
    for (const result of warmup) {
      if (result.status === 'fulfilled') result.value.release();
    }
    const failedWarmup = warmup.find(result => result.status === 'rejected');
    if (failedWarmup) {
      throw new SetupError(`Could not warm the pool with ${capacity} connections. Check the disposable PostgreSQL service and DESK_PG_PASSWORD`, {
        cause: failedWarmup.reason,
      });
    }
    assert.equal(pool.idleCount, capacity);

    let peakWaiting = 0;
    pool.on('acquire', () => {
      // Sample only when every connection is checked out.
      if (pool.idleCount === 0) peakWaiting = Math.max(peakWaiting, pool.waitingCount);
    });

    async function timedQuery(ticketId) {
      const requestedAt = performance.now();
      const client = await pool.connect();
      // The pool stops listening once a client is checked out. Losing the
      // connection must reject the query, not crash the process.
      const onError = () => {};
      client.on('error', onError);
      const checkedOutAt = performance.now();
      let completed = false;
      try {
        const { rows } = await client.query('SELECT $1::int AS ticket_id, pg_sleep($2)', [ticketId, delaySeconds]);
        assert.equal(rows[0].ticket_id, ticketId);
        completed = true;
        return {
          outcome: 'ok',
          queueMs: checkedOutAt - requestedAt,
          serviceMs: performance.now() - checkedOutAt,
        };
      } finally {
        client.removeListener('error', onError);
        client.release(!completed);
      }
    }

    const results = await Promise.allSettled(Array.from({ length: offered }, (_, index) =>
      gate.run(() => timedQuery(101 + index))));
    const attempts = results.map(result => {
      if (result.status === 'fulfilled') return result.value.value;
      if (result.reason instanceof OverloadedError) return { outcome: 'overloaded' };
      throw new Error('The measured PostgreSQL burst failed', { cause: result.reason });
    });
    const summary = summarizePressure(attempts);
    assert.equal(summary.successes, admitted);
    assert.equal(summary.overloads, offered - admitted);
    assert.equal(peakWaiting, admitted - capacity);
    assert.equal(pool.waitingCount, 0);
    assert.equal(pool.idleCount, capacity);

    return { poolCapacity: capacity, peakWaiting, ...summary };
  } finally {
    await pool.end();
  }
}

try {
  const password = process.env.DESK_PG_PASSWORD;
  if (!password) {
    throw new SetupError('Set DESK_PG_PASSWORD and start the disposable PostgreSQL service on 127.0.0.1:55432');
  }
  const { default: pg } = await import('pg').catch((error) => {
    throw new SetupError('Run npm ci in this chapter before measuring PostgreSQL', { cause: error });
  });
  const results = [await measureBurst(pg.Pool, 2, password), await measureBurst(pg.Pool, 4, password)];
  for (const result of results) {
    console.log(JSON.stringify(result, (_key, value) =>
      typeof value === 'number' && !Number.isInteger(value) ? Number(value.toFixed(2)) : value));
  }
} catch (error) {
  const setup = error instanceof SetupError;
  console.error(`${setup ? 'SETUP' : 'FAIL'}: ${error.message}`);
  if (error.cause) console.error(error.cause.message);
  process.exitCode = setup ? 2 : 1;
}
