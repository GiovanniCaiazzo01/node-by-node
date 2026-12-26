import test from 'node:test';
import assert from 'node:assert/strict';
import { runHttpDemo } from './demo-http.mjs';

test('a failed dependency is a failed API span even when a 502 reply is handled', async () => {
  const originalFetch = globalThis.fetch;
  let blocked = 0;
  globalThis.fetch = (url, options) => {
    // The demo's downstream request has no path; caller requests do.
    if (typeof url === 'string' && /^http:\/\/127\.0\.0\.1:\d+$/.test(url)) {
      blocked++;
      return Promise.reject(new Error('injected dependency failure'));
    }
    return originalFetch(url, options);
  };
  try {
    const result = await runHttpDemo();
    assert.equal(blocked, 2);
    assert.deepEqual(result.statuses, [502, 502, 404]);
    const api = result.spans.filter(span => span.service === 'api');
    assert.equal(api.length, 3);
    assert.equal(api.filter(span => span.status === 'error').length, 2,
      'a handled HTTP 502 must not make an unsuccessful dependency look healthy');
    assert.equal(api.find(span => span.status === 'ok')?.name, 'api.ticket');
    assert.equal(result.metrics.series.find(s => s.statusClass === '5xx')?.count, 2);
    assert.equal(result.metrics.series.find(s => s.statusClass === '4xx')?.count, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('successful lookups and an expected 404 remain successful spans', async () => {
  const result = await runHttpDemo();
  assert.deepEqual(result.statuses, [200, 200, 404]);
  assert.equal(result.spans.filter(span => span.service === 'api' && span.status === 'ok').length, 3);
  assert.equal(result.spans.filter(span => span.service === 'lookup').length, 2);
  assert.equal(result.metrics.series.find(s => s.statusClass === '2xx')?.count, 2);
  assert.equal(result.metrics.series.find(s => s.statusClass === '4xx')?.count, 1);
});


test('an actually stopped loopback lookup yields 502 and error spans, not a hidden success', async () => {
  const result = await runHttpDemo({ lookupOffline: true });
  assert.deepEqual(result.statuses, [502, 502, 404]);
  assert.equal(result.spans.filter(span => span.service === 'lookup').length, 0);
  const api = result.spans.filter(span => span.service === 'api');
  assert.equal(api.filter(span => span.status === 'error').length, 2);
  assert.equal(api.filter(span => span.status === 'ok').length, 1);
  assert.equal(result.metrics.series.find(s => s.statusClass === '5xx')?.count, 2);
  assert.equal(result.metrics.series.find(s => s.statusClass === '4xx')?.count, 1);
});

test('the offline fault mode only accepts a boolean', async () => {
  await assert.rejects(() => runHttpDemo({ lookupOffline: 'true' }), /lookupOffline must be boolean/);
});
