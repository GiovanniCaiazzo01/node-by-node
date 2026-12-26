import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from './app.mjs';

// Needs Fastify, but no database: a refused request must never reach the pool.
test('an anonymous request gets 401 before its body is parsed or validated', async t => {
  const pool = { async query() { throw new Error('an anonymous request reached the database'); } };
  const app = buildApp({ pool });
  t.after(() => app.close());
  for (const payload of ['{malformed', '{}']) {
    const response = await app.inject({
      method: 'PATCH', url: '/admin/tickets/101/status',
      headers: { 'content-type': 'application/json' }, payload,
    });
    assert.equal(response.statusCode, 401, `body ${payload}`);
    assert.equal(response.headers['www-authenticate'], 'Bearer');
  }
});
