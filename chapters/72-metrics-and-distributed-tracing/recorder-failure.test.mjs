import test from 'node:test';
import assert from 'node:assert/strict';
import { createTraceRecorder, parseTraceparent } from './trace.mjs';

test('a synchronous observer failure cannot turn successful ticket work into an error', async () => {
  const t = createTraceRecorder({ write() { throw new Error('sink unavailable'); } });
  const value = await t.runSpan('ticket.lookup', async () => {
    const ctx = parseTraceparent(t.currentTraceparent());
    assert.ok(ctx?.traceId);
    await Promise.resolve();
    return { id: 42 };
  });
  assert.deepEqual(value, { id: 42 });
  assert.equal(t.currentTraceparent(), null);
});

test('a failing observer must not replace the original application error', async () => {
  const original = new Error('lookup failed');
  const t = createTraceRecorder({ write() { throw new Error('sink unavailable'); } });
  await assert.rejects(t.runSpan('ticket.lookup', async () => { throw original; }), error => error === original);
});

test('a rejected asynchronous observer is handled without waiting for it', async () => {
  const t = createTraceRecorder({ write: async () => { throw new Error('export failed'); } });
  assert.equal(await t.runSpan('ticket.lookup', () => 'found'), 'found');
  await new Promise(resolve => setImmediate(resolve));
});

test('a healthy observer still receives child and parent status after async work', async () => {
  const saved = [];
  const t = createTraceRecorder({ write: span => saved.push(span) });
  await t.runSpan('ticket.lookup', async () => {
    await t.runSpan('lookup.downstream', async () => {});
  });
  assert.equal(saved.length, 2);
  assert.equal(saved[0].parentSpanId, saved[1].spanId);
  assert.deepEqual(saved.map(s => s.status), ['ok','ok']);
});

test('a real HTTP response remains 200 when its trace observer fails', async () => {
  const { createServer } = await import('node:http');
  const { once } = await import('node:events');
  const tracer = createTraceRecorder({ write() { throw new Error('observer offline'); } });
  const server = createServer((_request, response) => {
    void tracer.runSpan('ticket.lookup', async () => ({ id: 42 }))
      .then(ticket => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify(ticket));
      })
      .catch(() => response.writeHead(500).end('lookup failed'));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/tickets/42`, {
      signal: AbortSignal.timeout(2000)
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { id: 42 });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
