import test from 'node:test';
import assert from 'node:assert/strict';
import { countPrimes } from './cpu.mjs';
import { runCpuWorker, startReplica, requestReplica, stopReplica } from './topologies.mjs';
import { assessPoolBudget } from './solution.mjs';

test('CPU work in another JavaScript thread computes the same answer', async () => {
  assert.equal(await runCpuWorker(50_000), countPrimes(50_000));
});
test('invalid CPU task is rejected before Worker allocation', async () => {
  await assert.rejects(() => runCpuWorker(-1), RangeError);
});
test('two actual Node processes retain independent in-memory counters', async () => {
  const a = startReplica(), b = startReplica();
  try {
    const a1 = await requestReplica(a), a2 = await requestReplica(a), b1 = await requestReplica(b);
    assert.notEqual(a1.pid, b1.pid);
    assert.deepEqual([a1.handled, a2.handled, b1.handled], [1, 2, 1]);
  } finally { await Promise.all([stopReplica(a), stopReplica(b)]); }
});
test('one replica exits but the other process still responds', async () => {
  const a = startReplica(), b = startReplica();
  try {
    await requestReplica(a);
    await stopReplica(a);
    await assert.rejects(() => requestReplica(a), /disconnected/);
    assert.equal((await requestReplica(b)).handled, 1);
  } finally { await Promise.all([stopReplica(a), stopReplica(b)]); }
});
test('independent process pools can exceed a shared database budget', () => {
  assert.deepEqual(assessPoolBudget({ poolCount: 3, poolLimit: 10, databaseLimit: 32, reserved: 6 }), {
    configured: 30, available: 26, fits: false, headroom: -4,
  });
});
test('one pool and exactly fitting pools have consistent headroom', () => {
  assert.equal(assessPoolBudget({ poolCount: 1, poolLimit: 3, databaseLimit: 10, reserved: 2 }).headroom, 5);
  assert.equal(assessPoolBudget({ poolCount: 2, poolLimit: 4, databaseLimit: 10, reserved: 2 }).headroom, 0);
});
test('input validation rejects invalid reservations and multiplication overflow', () => {
  assert.throws(() => assessPoolBudget({ poolCount: 2, poolLimit: 3, databaseLimit: 3, reserved: 3 }), RangeError);
  assert.throws(() => assessPoolBudget({ poolCount: Number.MAX_SAFE_INTEGER, poolLimit: 3, databaseLimit: 100, reserved: 2 }), RangeError);
});
