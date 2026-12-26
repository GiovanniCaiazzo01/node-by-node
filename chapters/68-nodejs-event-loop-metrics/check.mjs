import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const file = process.argv[2];
if (!file || process.argv.length !== 3 || !/\.mjs$/.test(file)) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}
try {
  const { summarizeMetrics } = await import(pathToFileURL(resolve(file)).href);
  assert.equal(typeof summarizeMetrics, 'function', 'export summarizeMetrics');
  let calls = 0;
  const delay = { count: 4, percentile(p) { assert.equal(p, 95); calls++; return 24_000_000; }, max: 63_000_000 };
  const result = summarizeMetrics({ delay, elu: { active: 40, idle: 60, utilization: .4 }, cpu: { user: 21_000, system: 9_000 }, wallMs: 120 });
  assert.equal(result.delaySamples, 4);
  assert.equal(result.p95DelayMs, 24, 'p95 delay must convert nanoseconds to milliseconds');
  assert.equal(result.maxDelayMs, 63, 'max delay must convert nanoseconds to milliseconds');
  assert.equal(result.eluPercent, 40, 'ELU fraction is a percentage of loop time');
  assert.equal(result.processCpuPercent, 25, 'CPU percentage uses CPU microseconds / wall microseconds, not ELU');
  assert.deepEqual(Object.keys(result).sort(), ['delaySamples', 'eluPercent', 'maxDelayMs', 'p95DelayMs', 'processCpuPercent']);
  assert.equal(calls, 1);
  const empty = summarizeMetrics({ delay: { count: 0, get max() { throw Error('empty histogram accessed'); }, percentile() { throw Error('empty histogram accessed'); } }, elu: { utilization: 0 }, cpu: { user: 12_000, system: 3_000 }, wallMs: 10 });
  assert.deepEqual([empty.delaySamples, empty.p95DelayMs, empty.maxDelayMs], [0, null, null], 'empty histogram is not a zero delay');
  assert.equal(empty.processCpuPercent, 150, 'CPU time can exceed wall time');
  const input = { delay, elu: { utilization: 0 }, cpu: { user: 0, system: 0 }, wallMs: 10 };
  for (const wallMs of [0, -1, Infinity]) {
    assert.throws(() => summarizeMetrics({ ...input, wallMs }), undefined, 'invalid wall duration must be rejected');
  }
  for (const count of [-1, 0.5]) {
    assert.throws(() => summarizeMetrics({ ...input, delay: { ...delay, count } }), undefined, 'invalid sample count must be rejected');
  }
  console.log('PASS: delay units, ELU, process CPU and empty-window reporting');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
