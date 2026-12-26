import test from 'node:test';
import assert from 'node:assert/strict';
import { runFleet } from './fleet.mjs';

test('accepted long batch completes across multiple bounded IPC waves', { timeout: 15_000 }, async () => {
  // 18 jobs / three shared slots = six waves, each with a 900ms timer.
  // Even without scheduling overhead, healthy completion needs about 5.4s.
  const result = await runFleet({ jobs: 18, delayMs: 900 });
  assert.equal(result.completed, 18);
  assert.equal(result.peakActive, 3);
  assert.equal(result.consumerPids.length, 2);
  assert.ok(result.peakByConsumer.every(n => n > 0 && n <= 2));
});
