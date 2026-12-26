import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const file = process.argv[2];
if (!file || process.argv.length !== 3 || !file.endsWith('.mjs')) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}
const base = {
  workload: { method: 'GET', path: '/tickets/101', attempts: 80, concurrency: 4, warmup: 4 },
  dataset: 'ticket-fixture-v1', environment: 'same-local-machine', succeeded: 80, failed: 0, p95Ms: 12
};
const candidate = { ...base, workload: { ...base.workload }, p95Ms: 14 };
const withWorkload = (report, fields) => ({ ...report, workload: { ...report.workload, ...fields } });
const withFailure = { ...base, succeeded: 79, failed: 1, p95Ms: 3 };
const minimum = { ...withWorkload(base, { attempts: 40, concurrency: 1, warmup: 0 }), succeeded: 40, p95Ms: 0 };
const scenarios = [
  ['slower candidate', base, candidate, true, 'matched'],
  ['faster candidate', base, { ...candidate, p95Ms: 5 }, true, 'matched'],
  ['minimum valid counts', minimum, minimum, true, 'matched'],
  ['candidate request failure', base, withFailure, false, 'errors'],
  ['baseline request failure', withFailure, candidate, false, 'errors'],
  ['errors take precedence over mismatched workload', withFailure, { ...candidate, dataset: 'other-data' }, false, 'errors'],
  ['different method', base, withWorkload(candidate, { method: 'POST' }), false, 'workload'],
  ['different path', base, withWorkload(candidate, { path: '/tickets/102' }), false, 'workload'],
  ['different attempts', base, { ...withWorkload(candidate, { attempts: 81 }), succeeded: 81 }, false, 'workload'],
  ['different concurrency', base, withWorkload(candidate, { concurrency: 8 }), false, 'workload'],
  ['different warmup', base, withWorkload(candidate, { warmup: 0 }), false, 'workload'],
  ['different dataset', base, { ...candidate, dataset: 'other-data' }, false, 'workload'],
  ['different environment', base, { ...candidate, environment: 'another-host' }, false, 'workload'],
  ['candidate counts do not add up', base, { ...candidate, succeeded: 79 }, false, 'invalid'],
  ['baseline counts do not add up', { ...base, succeeded: 79 }, candidate, false, 'invalid'],
  ['invalid takes precedence over errors', { ...base, dataset: '' }, withFailure, false, 'invalid'],
  ['too few attempts', base, { ...withWorkload(candidate, { attempts: 39 }), succeeded: 39 }, false, 'invalid'],
  ['fractional concurrency', base, withWorkload(candidate, { concurrency: 1.5 }), false, 'invalid'],
  ['negative warmup', base, withWorkload(candidate, { warmup: -1 }), false, 'invalid'],
  ['invalid path type', base, withWorkload(candidate, { path: null }), false, 'invalid'],
  ['empty environment', base, { ...candidate, environment: '' }, false, 'invalid'],
  ['negative failure count', base, { ...candidate, succeeded: 81, failed: -1 }, false, 'invalid'],
  ['fractional counts', base, { ...candidate, succeeded: 79.5, failed: 0.5 }, false, 'invalid'],
  ['non-finite p95', base, { ...candidate, p95Ms: Infinity }, false, 'invalid'],
  ['negative p95', base, { ...candidate, p95Ms: -1 }, false, 'invalid'],
];
try {
  const { assess } = await import(pathToFileURL(resolve(file)).href);
  assert.equal(typeof assess, 'function', 'export assess(base, candidate)');
  for (let i = 0; i < scenarios.length; i++) {
    const [name, a, b, comparable, reason] = scenarios[i];
    assert.deepEqual(assess(structuredClone(a), structuredClone(b)), { comparable, reason }, `case ${i + 1}: ${name}`);
  }
  console.log(`PASS: ${scenarios.length} comparisons`);
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
}
