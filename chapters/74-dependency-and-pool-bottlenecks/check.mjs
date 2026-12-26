import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.argv.length !== 3 || !/^\.?\.?\/?[\w./-]+\.mjs$/.test(process.argv[2])) {
  console.error('Usage: node check.mjs solution.mjs');
  process.exit(2);
}
try {
  const modulePath = pathToFileURL(resolve(process.argv[2])).href;
  const { summarizePressure } = await import(modulePath);
  if (typeof summarizePressure !== 'function') throw new Error('Missing summarizePressure function');
  const samples = [
    { outcome: 'ok', queueMs: 0, serviceMs: 10 },
    { outcome: 'ok', queueMs: 50, serviceMs: 10 },
    { outcome: 'failed', queueMs: 80, serviceMs: 20 },
    { outcome: 'overloaded' },
  ];
  const result = summarizePressure(samples);
  const expected = { offered: 4, completed: 3, successes: 2, failures: 1,
    overloads: 1, p95QueueMs: 80, p95ServiceMs: 20, p95TotalMs: 100 };
  for (const [key, value] of Object.entries(expected)) {
    if (result[key] !== value) throw new Error(`${key}: expected ${value}, got ${result[key]}`);
  }
  const rejected = summarizePressure([{ outcome: 'overloaded' }]);
  const allRejected = { offered: 1, completed: 0, successes: 0, failures: 0,
    overloads: 1, p95QueueMs: null, p95ServiceMs: null, p95TotalMs: null };
  for (const [key, value] of Object.entries(allRejected)) {
    assert.equal(rejected[key], value, `all-overloaded window: ${key}`);
  }
  const separatePeaks = summarizePressure([
    { outcome: 'ok', queueMs: 90, serviceMs: 3 },
    { outcome: 'failed', queueMs: 2, serviceMs: 80 },
  ]);
  assert.equal(separatePeaks.p95TotalMs, 93, 'compute the percentile of per-attempt totals');
  const oneOutlier = summarizePressure([
    { outcome: 'ok', queueMs: 90, serviceMs: 90 },
    ...Array.from({ length: 19 }, () => ({ outcome: 'ok', queueMs: 2, serviceMs: 3 })),
  ]);
  assert.equal(oneOutlier.p95QueueMs, 2, 'nearest-rank p95 selects rank 19 of 20 queued attempts');
  assert.equal(oneOutlier.p95ServiceMs, 3, 'nearest-rank p95 selects rank 19 of 20 service observations');
  assert.equal(oneOutlier.p95TotalMs, 5, 'nearest-rank p95 selects rank 19 of 20 total durations');

  for (const [label, input] of [
    ['empty input', []],
    ['unknown outcome', [{ outcome: 'unknown', queueMs: 1, serviceMs: 2 }]],
    ['negative queue time', [{ outcome: 'ok', queueMs: -1, serviceMs: 2 }]],
    ['nonfinite service time', [{ outcome: 'ok', queueMs: 1, serviceMs: Infinity }]],
    ['missing service time', [{ outcome: 'failed', queueMs: 1 }]],
    ['queue time on an overload', [{ outcome: 'overloaded', queueMs: 0 }]],
    ['service time on an overload', [{ outcome: 'overloaded', serviceMs: 0 }]],
  ]) {
    assert.throws(() => summarizePressure(input), TypeError, `reject ${label}`);
  }
  console.log('PASS: queue, service, total, overload and invalid-input boundaries');
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
}
