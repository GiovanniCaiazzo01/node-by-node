import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWindow } from './sli.mjs';

function windowOf(good, bad, target) {
  const samples = [
    ...Array.from({ length: good }, () => ({ status: 200, durationMs: 10 })),
    ...Array.from({ length: bad }, () => ({ status: 503, durationMs: 1 })),
  ];
  return summarizeWindow(samples, { thresholdMs: 50, target, elapsedMs: 1000 });
}

test('exactly 28% good out of 25 satisfies a 28% target', () => {
  // In binary floating point, 0.28 * 25 is 7.000000000000001.
  const result = windowOf(7, 18, 0.28);
  assert.equal(result.allowedBad, 18);
  assert.equal(result.budgetRemaining, 0);
  assert.equal(result.meetsObjective, true);
});

test('one fewer good request still misses the same target', () => {
  const result = windowOf(6, 19, 0.28);
  assert.equal(result.allowedBad, 18);
  assert.equal(result.budgetRemaining, -1);
  assert.equal(result.meetsObjective, false);
});

test('another exact percentage boundary does not lose one allowed failure', () => {
  const result = windowOf(7, 43, 0.14);
  assert.equal(result.allowedBad, 43);
  assert.equal(result.meetsObjective, true);
});

test('small 95% windows and 100% target still require enough good requests', () => {
  assert.equal(windowOf(1, 1, 0.95).allowedBad, 0);
  assert.equal(windowOf(1, 1, 0.95).meetsObjective, false);
  assert.equal(windowOf(4, 1, 1).allowedBad, 0);
  assert.equal(windowOf(5, 0, 1).meetsObjective, true);
});
