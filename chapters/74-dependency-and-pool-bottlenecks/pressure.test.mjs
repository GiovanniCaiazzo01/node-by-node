import test from 'node:test';
import assert from 'node:assert/strict';
import { createGate, OverloadedError } from './gate.mjs';
import { summarizePressure } from './report.mjs';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('bounds running work and waiting requests before the dependency', async () => {
  const hold = deferred();
  const gate = createGate({ maxActive: 2, maxQueued: 2 });
  const jobs = Array.from({ length: 4 }, (_, i) => gate.run(async () => {
    if (i < 2) await hold.promise;
    return i;
  }));
  assert.deepEqual(gate.snapshot(), { active: 2, waiting: 2, peakActive: 2 });
  await assert.rejects(gate.run(() => 5), OverloadedError);
  hold.resolve();
  const result = await Promise.all(jobs);
  assert.deepEqual(result.map(x => x.value), [0, 1, 2, 3]);
  assert.deepEqual(gate.snapshot(), { active: 0, waiting: 0, peakActive: 2 });
  assert.ok(result.every(x => x.queueMs >= 0 && x.serviceMs >= 0));
});

test('failure releases the slot and serves the queued request', async () => {
  const gate = createGate({ maxActive: 1, maxQueued: 1 });
  const hold = deferred();
  const first = gate.run(async () => { await hold.promise; throw Error('downstream failed'); });
  const second = gate.run(async () => 42);
  hold.resolve();
  await assert.rejects(first, /downstream failed/);
  assert.equal((await second).value, 42);
  assert.equal(gate.snapshot().active, 0);
});

test('rejects invalid capacity and task input', () => {
  assert.throws(() => createGate({ maxActive: 0, maxQueued: 1 }), TypeError);
  assert.throws(() => createGate({ maxActive: 1, maxQueued: -1 }), TypeError);
  assert.throws(() => createGate({ maxActive: 1, maxQueued: 0 }).run(123), TypeError);
});

test('summarizes waiting, execution and overload separately', () => {
  assert.deepEqual(summarizePressure([
    { outcome: 'ok', queueMs: 0, serviceMs: 10 },
    { outcome: 'failed', queueMs: 40, serviceMs: 20 },
    { outcome: 'overloaded' },
  ]), { offered: 3, completed: 2, successes: 1, failures: 1, overloads: 1,
    p95QueueMs: 40, p95ServiceMs: 20, p95TotalMs: 60 });
});

test('has no fictitious p95 when every request is rejected', () => {
  const summary = summarizePressure([{ outcome: 'overloaded' }]);
  assert.equal(summary.p95TotalMs, null);
  assert.equal(summary.offered, 1);
});

test('rejects bad and missing phase timings', () => {
  for (const samples of [[], [{ outcome: 'ok', queueMs: -1, serviceMs: 2 }],
    [{ outcome: 'ok', queueMs: 2 }], [{ outcome: 'overloaded', serviceMs: 0 }],
    [{ outcome: 'unknown' }]]) assert.throws(() => summarizePressure(samples), TypeError);
});
