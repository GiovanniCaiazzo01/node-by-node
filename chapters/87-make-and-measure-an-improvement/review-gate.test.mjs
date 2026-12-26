import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewImprovement } from './solution.mjs';

const settings = {
  method: 'GET', path: '/tickets/101/view', dependencyDelayMs: 25,
  count: 24, warmup: 8, concurrency: 4, timeoutMs: 1000,
};

// These are controlled policy inputs, NOT observed performance measurements.
function evidenceForGains(gains) {
  const report = (p95Ms) => ({
    settings: { ...settings }, attempts: 24, failures: 0, p95Ms,
    requestsPerSecond: 100, peakDownstream: 4,
  });
  return {
    contractChecked: true, failureChecked: true,
    pairs: gains.map(gain => ({ before: report(100), after: report(100 - gain) })),
  };
}

test('four pairs use the average of the two middle gains, not the upper middle', () => {
  const result = reviewImprovement(evidenceForGains([20, 2, 15, 3]));
  assert.equal(result.medianP95ReductionPct, 9);
  assert.equal(result.decision, 'inconclusive');
  assert.ok(result.reasons.includes('gain_below_exercise_threshold'));
});

test('four pairs with true median exactly 10% satisfy the exercise threshold', () => {
  const result = reviewImprovement(evidenceForGains([12, 8, 11, 9]));
  assert.equal(result.medianP95ReductionPct, 10);
  assert.equal(result.decision, 'promising');
  assert.deepEqual(result.reasons, []);
});

test('three pairs still use their single middle gain', () => {
  const result = reviewImprovement(evidenceForGains([20, 5, 14]));
  assert.equal(result.medianP95ReductionPct, 14);
  assert.equal(result.decision, 'promising');
});
