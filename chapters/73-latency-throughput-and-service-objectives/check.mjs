import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { lstatSync } from 'node:fs';

if (process.argv.length !== 3 || !/^\.?\/?[a-z][\w-]*\.mjs$/.test(process.argv[2])) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}
let candidate;
try {
  const path = resolve(import.meta.dirname, process.argv[2]);
  if (!path.startsWith(import.meta.dirname + '/') || !lstatSync(path).isFile()) {
    throw new Error('Not a local file');
  }
  candidate = (await import(pathToFileURL(path).href)).summarizeWindow;
  if (typeof candidate !== 'function') throw new Error('Missing summarizeWindow');
} catch {
  console.error('Cannot load trusted local candidate');
  process.exit(2);
}
const samples = [
  ...Array.from({ length: 8 }, () => ({ status: 200, durationMs: 10 })),
  { status: 200, durationMs: 200 },
  { status: 503, durationMs: 1 },
];
const config = { thresholdMs: 50, target: 0.8, elapsedMs: 1000 };
try {
  const { goodRatio, errorRate, ...summary } = candidate(samples, config);
  assert.ok(typeof goodRatio === 'number' && Math.abs(goodRatio - 0.8) < 1e-12, 'report good requests divided by attempts');
  assert.ok(typeof errorRate === 'number' && Math.abs(errorRate - 0.1) < 1e-12, 'report errors divided by attempts');
  assert.deepEqual(summary, {
    attempts: 10, good: 8, bad: 2, errors: 1,
    throughputPerSecond: 10,
    p50Ms: 10, p95Ms: 200, p99Ms: 200,
    allowedBad: 2, budgetRemaining: 0, meetsObjective: true,
  }, 'include fast failures and slow successes in the bad count');
  assert.deepEqual(candidate([{ status: 503, durationMs: 1 }], { ...config, elapsedMs: 500 }), {
    attempts: 1, good: 0, bad: 1, errors: 1,
    goodRatio: 0, errorRate: 1, throughputPerSecond: 2,
    p50Ms: null, p95Ms: null, p99Ms: null,
    allowedBad: 0, budgetRemaining: -1, meetsObjective: false,
  }, 'an all-error window has no successful latency');

  const small = candidate([
    { status: 204, durationMs: 50 }, { status: 300, durationMs: 1 },
  ], { ...config, target: 0.95 });
  assert.equal(small.good, 1, 'count 2xx at the threshold and exclude 3xx');
  assert.equal(small.budgetRemaining, -1, 'one bad request exceeds the budget in a two-request window');
  assert.equal(small.meetsObjective, false);

  const exactBoundary = [
    ...Array.from({ length: 7 }, () => ({ status: 200, durationMs: 10 })),
    ...Array.from({ length: 18 }, () => ({ status: 503, durationMs: 1 })),
  ];
  const boundaryConfig = { ...config, target: 0.28 };
  const boundary = candidate(exactBoundary, boundaryConfig);
  assert.equal(boundary.allowedBad, 18, 'seven good requests are enough at the exact SLO boundary');
  assert.equal(boundary.budgetRemaining, 0);
  assert.equal(boundary.meetsObjective, true);
  const belowBoundary = candidate([...exactBoundary.slice(1), { status: 503, durationMs: 1 }], boundaryConfig);
  assert.equal(belowBoundary.budgetRemaining, -1, 'six good requests exceed the budget by one');
  assert.equal(belowBoundary.meetsObjective, false);

  for (const [label, invalidSamples, changes = {}] of [
    ['empty window', []],
    ['invalid HTTP status', [{ status: 600, durationMs: 1 }]],
    ['fractional HTTP status', [{ status: 200.5, durationMs: 1 }]],
    ['negative duration', [{ status: 200, durationMs: -1 }]],
    ['nonfinite duration', [{ status: 200, durationMs: Infinity }]],
    ['nonpositive elapsed time', samples, { elapsedMs: 0 }],
    ['nonpositive threshold', samples, { thresholdMs: 0 }],
    ['nonpositive target', samples, { target: 0 }],
    ['target above one', samples, { target: 1.1 }],
  ]) {
    assert.throws(() => candidate(invalidSamples, { ...config, ...changes }), Error, `reject ${label}`);
  }
  console.log('PASS: request outcomes and SLO budget');
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
}
