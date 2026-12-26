import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { summarizeMetrics } from './solution.mjs';
import { blockFor, observeWindow } from './monitor.mjs';

test('nanoseconds become milliseconds, and CPU usage is not ELU', () => {
  const result = summarizeMetrics({ delay: { count: 2, percentile: () => 12_000_000, max: 30_000_000 }, elu: { utilization: 0.2 }, cpu: { user: 20_000, system: 5_000 }, wallMs: 100 });
  assert.deepEqual(result, { delaySamples: 2, p95DelayMs: 12, maxDelayMs: 30, eluPercent: 20, processCpuPercent: 25 });
});

test('empty histogram is unknown, not zero delay', () => {
  const result = summarizeMetrics({ delay: { count: 0 }, elu: { utilization: 0 }, cpu: { user: 0, system: 0 }, wallMs: 20 });
  assert.equal(result.p95DelayMs, null);
  assert.equal(result.maxDelayMs, null);
});

test('invalid wall time does not silently divide by zero', () => {
  assert.throws(() => summarizeMetrics({ delay: { count: 0 }, elu: { utilization: 0 }, cpu: { user: 0, system: 0 }, wallMs: 0 }), RangeError);
});

test('negative or fractional sample counts are rejected', () => {
  for (const count of [-1, 0.5]) assert.throws(() => summarizeMetrics({ delay: { count }, elu: { utilization: 0 }, cpu: { user: 0, system: 0 }, wallMs: 10 }), RangeError);
});

test('short blocking demo is bounded', () => {
  for (const value of [-1, 0, 201, Number.POSITIVE_INFINITY]) assert.throws(() => blockFor(value), RangeError);
});

test('a real idle window produces event-loop samples and utilization values', async () => {
  const report = await observeWindow('idle', () => sleep(80));
  assert.equal(report.label, 'idle');
  assert.ok(report.delaySamples > 0);
  assert.ok(Number.isFinite(report.p95DelayMs) && report.p95DelayMs >= 0);
  assert.ok(report.eluPercent >= 0 && report.eluPercent <= 100);
  assert.ok(Number.isFinite(report.processCpuPercent) && report.processCpuPercent >= 0);
});

test('a real blocked loop yields a delayed sampler wake-up', async () => {
  const report = await observeWindow('blocked', async () => { await sleep(25); blockFor(100); await sleep(20); });
  assert.ok(report.delaySamples > 0);
  assert.ok(report.maxDelayMs > 40, `expected a delayed timer wake-up, got ${report.maxDelayMs}ms`);
});

test('failing work rejects instead of reporting a successful window', async () => {
  await assert.rejects(observeWindow('error', async () => { throw new Error('work failed'); }), /work failed/);
});
