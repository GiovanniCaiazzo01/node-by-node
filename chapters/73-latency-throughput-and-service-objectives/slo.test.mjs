import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWindow } from './sli.mjs';
import { observeLocalRequests } from './demo-http.mjs';

const config = { thresholdMs: 50, target: 0.8, elapsedMs: 1000 };
test('includes fast failures and slow successes in the bad count', () => {
  const samples = [
    ...Array.from({ length: 8 }, () => ({ status: 200, durationMs: 10 })),
    { status: 200, durationMs: 200 }, { status: 503, durationMs: 1 },
  ];
  assert.deepEqual(summarizeWindow(samples, config), {
    attempts: 10, good: 8, bad: 2, errors: 1,
    goodRatio: 0.8, errorRate: 0.1, throughputPerSecond: 10,
    p50Ms: 10, p95Ms: 200, p99Ms: 200,
    allowedBad: 2, budgetRemaining: 0, meetsObjective: true,
  });
});
test('small windows cannot round bad requests into the budget', () => {
  const r = summarizeWindow([{ status: 200, durationMs: 5 }, { status: 503, durationMs: 1 }], {
    thresholdMs: 50, target: 0.95, elapsedMs: 100,
  });
  assert.equal(r.allowedBad, 0);
  assert.equal(r.budgetRemaining, -1);
  assert.equal(r.meetsObjective, false);
});
test('no successful latency is null, not zero', () => {
  const r = summarizeWindow([{ status: 503, durationMs: 0 }], config);
  assert.equal(r.p95Ms, null);
  assert.equal(r.good, 0);
});
test('the threshold boundary is inclusive', () => {
  assert.equal(summarizeWindow([{ status: 200, durationMs: 50 }], config).good, 1);
});
test('rejects invalid windows and non-finite observations', () => {
  assert.throws(() => summarizeWindow([], config), RangeError);
  assert.throws(() => summarizeWindow([{ status: 200, durationMs: Infinity }], config), RangeError);
  assert.throws(() => summarizeWindow([{ status: 200, durationMs: -1 }], config), RangeError);
  assert.throws(() => summarizeWindow([{ status: 999, durationMs: 1 }], config), RangeError);
  assert.throws(() => summarizeWindow([{ status: 200, durationMs: 1 }], { ...config, elapsedMs: 0 }), RangeError);
});
test('loopback HTTP reports completed requests, including real 503', async () => {
  const { samples, elapsedMs } = await observeLocalRequests();
  assert.deepEqual(samples.map(s => s.status), [200, 200, 200, 503]);
  assert.ok(samples.every(s => Number.isFinite(s.durationMs) && s.durationMs >= 0));
  assert.equal(summarizeWindow(samples, { thresholdMs: 30, target: 0.75, elapsedMs }).errors, 1);
});
