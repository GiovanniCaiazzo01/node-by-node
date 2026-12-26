import assert from 'node:assert/strict';

let pool;
let app;
let fixtureReady = false;
let output;
try {
  // Only use the disposable Chapter 29 database. Run schema.sql first.
  if (!['127.0.0.1', 'localhost'].includes(process.env.PGHOST) ||
      process.env.PGPORT !== '55432' || process.env.PGUSER !== 'desk_local' ||
      process.env.PGDATABASE !== 'support_desk' || !process.env.PGPASSWORD) {
    throw new Error('Configure the disposable Chapter 29 local PostgreSQL environment first');
  }
  const { default: pg } = await import('pg');
  const { buildApp } = await import('./app.mjs');
  pool = new pg.Pool({ max: 2, connectionTimeoutMillis: 2500, statement_timeout: 3000 });
  pool.on('error', (error) => console.error('Idle PostgreSQL client failed:', error.message));
  await pool.query({
    text: 'SELECT 1 FROM desk_ch47_lab.tickets LIMIT 0',
    query_timeout: 6_000,
  });
  fixtureReady = true;
  app = buildApp({ pool, ownerId: 1 });

  const get = await app.inject({ method: 'GET', url: '/tickets/101' });
  assert.equal(get.statusCode, 200, `Read returned HTTP ${get.statusCode}, expected 200`);
  const change = await app.inject({ method: 'PATCH', url: '/tickets/101/status', payload: { status: 'in_progress' } });
  assert.equal(change.statusCode, 200, `Status change returned HTTP ${change.statusCode}, expected 200`);
  const hidden = await app.inject({ method: 'GET', url: '/tickets/103' });
  assert.equal(hidden.statusCode, 404, `Other owner returned HTTP ${hidden.statusCode}, expected 404`);
  output = [
    `read: ${get.statusCode} ${get.body}`,
    `changed: ${change.statusCode} ${change.body}`,
    `other owner: ${hidden.statusCode}`,
  ];
} catch (error) {
  console.error(fixtureReady
    ? `FAIL: ${error.message}`
    : `SETUP: run npm ci, start the Chapter 29 database and follow the Chapter 47 standalone block. (${error.message})`);
  process.exitCode = fixtureReady ? 1 : 2;
} finally {
  try {
    if (app) await app.close();
    else await pool?.end();
  } catch (error) {
    console.error(`FAIL: PostgreSQL shutdown failed. (${error.message})`);
    process.exitCode = 1;
  }
}

if (!process.exitCode) console.log(output.join('\n'));
