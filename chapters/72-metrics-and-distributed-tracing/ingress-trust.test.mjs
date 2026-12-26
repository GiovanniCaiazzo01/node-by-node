import test from 'node:test';
import assert from 'node:assert/strict';
import { runHttpDemo } from './demo-http.mjs';

const FORGED = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
const forgedTraceId = FORGED.split('-')[1];

test('public caller cannot choose the API trace root, but the trusted lookup still links', async () => {
  const originalFetch = globalThis.fetch;
  let injected = 0;
  // Only the public /tickets/1 request is changed. Internal lookup requests
  // must still carry the API-generated parent header for linking.
  globalThis.fetch = (input, init) => {
    if (typeof input === 'string' && new URL(input).pathname === '/tickets/1') {
      injected++;
      return originalFetch(input, { ...init, headers: { ...init?.headers, traceparent: FORGED } });
    }
    return originalFetch(input, init);
  };
  try {
    const result = await runHttpDemo();
    assert.equal(injected, 1, 'one real HTTP caller supplied the forged header');
    assert.deepEqual(result.statuses, [200, 200, 404]);
    const roots = result.spans.filter(item => item.service === 'api');
    const children = result.spans.filter(item => item.service === 'lookup');
    assert.equal(roots.length, 3);
    assert.equal(children.length, 2);
    assert.ok(roots.every(root => root.parentSpanId === null && root.traceId !== forgedTraceId),
      'publicly supplied traceparent must not choose an API trace root');
    assert.ok(children.every(child => roots.some(root =>
      child.traceId === root.traceId && child.parentSpanId === root.spanId)),
      'the internal HTTP boundary must still propagate the trusted parent');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
