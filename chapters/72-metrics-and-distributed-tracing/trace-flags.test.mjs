import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTraceparent, createTraceRecorder } from './trace.mjs';

const base = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-';

test('outbound W3C version 00 clears reserved bits, preserves sampled bit and trace links', async () => {
  for (const [incomingFlags, expectedFlags] of [['ff', '01'], ['04', '00'], ['01', '01'], ['00', '00']]) {
    const emitted = [];
    const t = createTraceRecorder({ write: s => emitted.push(s) });
    await t.runSpan('receiver', async () => {
      const outbound = parseTraceparent(t.currentTraceparent());
      assert.equal(outbound.flags, expectedFlags, `received ${incomingFlags}: emitted ${outbound.flags}`);
      assert.equal(outbound.traceId, parseTraceparent(base + incomingFlags).traceId);
      assert.equal(outbound.spanId.length, 16);
      await t.runSpan('nested', async () => {
        assert.equal(parseTraceparent(t.currentTraceparent()).flags, expectedFlags);
      });
    }, { incomingTraceparent: base + incomingFlags });
    assert.equal(emitted[0].parentSpanId, emitted[1].spanId);
    assert.equal(emitted[1].parentSpanId, parseTraceparent(base + incomingFlags).spanId);
  }
});

test('an HTTP downstream receives normalized flags and the current parent ID', async () => {
  const { createServer } = await import('node:http');
  const { once } = await import('node:events');
  const apiTrace = createTraceRecorder();
  let observed;
  const lookup = createServer((request, response) => {
    observed = parseTraceparent(request.headers.traceparent);
    response.writeHead(200).end('ok');
  });
  lookup.listen(0, '127.0.0.1');
  await once(lookup, 'listening');
  try {
    await apiTrace.runSpan('api', async () => {
      const parent = parseTraceparent(apiTrace.currentTraceparent());
      const target = `http://127.0.0.1:${lookup.address().port}/`;
      const response = await fetch(target, {
        headers: { traceparent: apiTrace.currentTraceparent() },
        signal: AbortSignal.timeout(2000)
      });
      assert.equal(response.status, 200);
      await response.text();
      assert.equal(observed.traceId, parent.traceId);
      assert.equal(observed.spanId, parent.spanId);
      assert.equal(observed.flags, '00');
    }, { incomingTraceparent: base + 'fe' });
  } finally {
    lookup.closeAllConnections();
    await new Promise(resolve => lookup.close(resolve));
  }
});
