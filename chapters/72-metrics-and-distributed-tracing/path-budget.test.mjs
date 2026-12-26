import test from 'node:test';
import assert from 'node:assert/strict';
import { runHttpDemo } from './demo-http.mjs';

// Exercises the actual API->metrics integration, not just an isolated Map.
test('a long unknown HTTP path is a 404 and one bounded other-series observation', async () => {
  const outcome = await runHttpDemo({ extraPath: `/${'x'.repeat(2200)}` });
  assert.deepEqual(outcome.statuses, [200, 200, 404, 404]);
  assert.equal(outcome.metrics.series.find(s => s.route === 'other' && s.statusClass === '4xx')?.count, 2);
  assert.equal(outcome.metrics.series.length, 2);
  const api = outcome.spans.filter(s => s.service === 'api');
  assert.equal(api.length, 4);
  assert.ok(api.every(s => s.status === 'ok'), 'a measurement problem must not turn completed HTTP work into failed spans');
});

test('oversized ticket-shaped targets do not create an ID-derived label', async () => {
  const { createRequestMetrics } = await import('./solution.mjs');
  const metrics = createRequestMetrics();
  const longId = `/tickets/${'9'.repeat(2200)}`;
  metrics.record({ method: 'GET', path: longId, statusCode: 404, durationMs: 3 });
  const { series } = metrics.snapshot();
  assert.deepEqual(series.map(({ route, statusClass, count }) => ({ route, statusClass, count })), [
    { route: 'other', statusClass: '4xx', count: 1 }
  ]);
  assert.equal(JSON.stringify(series).includes(longId), false);
});
