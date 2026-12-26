import test from 'node:test';
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { buildApp } from './fastify-demo.mjs';

test('Pino/Fastify request logger correlates concurrent requests without secrets', async () => {
  const entries = [];
  const stream = new Writable({
    write(chunk, encoding, done) {
      for (const line of String(chunk).split('\n').filter(Boolean)) entries.push(JSON.parse(line));
      done();
    }
  });
  const app = buildApp({ stream });
  try {
    const [first, second, invalid] = await Promise.all([
      app.inject({ method: 'GET', url: '/tickets/1', headers: { 'x-request-id': 'spoofed', authorization: 'Bearer sensitive-value' } }),
      app.inject({ method: 'GET', url: '/tickets/2' }),
      app.inject({ method: 'GET', url: '/tickets/not-an-id' })
    ]);
    assert.deepEqual([first.statusCode, second.statusCode, invalid.statusCode], [200, 200, 400]);
    const lookup = entries.filter(entry => entry.event === 'ticket.lookup');
    assert.equal(lookup.length, 2);
    assert.notEqual(first.headers['x-request-id'], second.headers['x-request-id']);
    assert.deepEqual(new Set(lookup.map(entry => entry.reqId)), new Set([first.headers['x-request-id'], second.headers['x-request-id']]));
    assert.equal(JSON.stringify(entries).includes('sensitive-value'), false);
    assert.equal(JSON.stringify(entries).includes('spoofed'), false);
  } finally {
    await app.close();
  }
});
