import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import test from 'node:test';
import { buildApp } from './app.mjs';

test('capstone correlates successful and failed HTTP responses without logging client data', async t => {
  let output = '';
  const logStream = new Writable({ write(chunk, _encoding, done) { output += chunk; done(); } });
  const pool = { async query() { throw Object.assign(new Error('private-database-detail'), { code: '57P01' }); } };
  const app = buildApp(pool, { logStream });
  t.after(() => app.close());
  const bearer = 'a'.repeat(64);
  const [live, databaseFailure, invalid, missing] = await Promise.all([
    app.inject({ method: 'GET', url: '/live', headers: { 'x-request-id': 'caller-supplied-identifier' } }),
    app.inject({ method: 'GET', url: '/tickets/721941?details=private-query-value',
      headers: { authorization: `Bearer ${bearer}`, cookie: 'session=private-cookie-value' } }),
    app.inject({ method: 'POST', url: '/users/register', payload: { extra: 'private-body-value' } }),
    app.inject({ method: 'GET', url: '/private-unmatched-path' }),
  ]);
  const replies = [live, databaseFailure, invalid, missing];
  assert.deepEqual(replies.map(res => res.statusCode), [200, 500, 400, 404]);
  const ids = replies.map(res => res.headers['x-request-id']);
  assert.equal(new Set(ids).size, 4);
  assert.ok(ids.every(id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)));
  const records = output.trim().split('\n').map(line => JSON.parse(line));
  const access = records.filter(record => record.event === 'http.response');
  assert.equal(access.length, 4);
  for (const [index, route] of ['/live', '/tickets/:id', '/users/register', '<unmatched>'].entries()) {
    const record = access.find(item => item.reqId === ids[index]);
    assert.equal(record?.route, route);
    assert.equal(record.statusCode, replies[index].statusCode);
    assert.ok(Number.isFinite(record.elapsedMs) && record.elapsedMs >= 0);
  }
  const failure = records.find(record => record.event === 'http.handler_failed');
  assert.equal(failure?.reqId, ids[1]);
  assert.equal(failure.code, '57P01');
  for (const hidden of [bearer, 'caller-supplied-identifier', '721941', 'private-query-value', 'private-cookie-value',
    'private-body-value', 'private-database-detail', 'private-unmatched-path']) {
    assert.equal(output.includes(hidden), false, `log leaked fixture value: ${hidden}`);
  }
});
