import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAdmission, OverloadedError } from './admission.mjs';

test('keeps running work and the waiting queue bounded under a burst', async () => {
  const admission = createAdmission({ maxActive: 2, maxWaiting: 1 });
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  let running = 0;
  let peak = 0;
  const job = async (id) => {
    running++;
    peak = Math.max(peak, running);
    try { await blocked; return id; }
    finally { running--; }
  };
  const first = admission.run(() => job(1));
  const second = admission.run(() => job(2));
  const third = admission.run(() => job(3));
  const fourth = admission.run(() => job(4));
  assert.deepEqual(admission.stats(), { active: 2, waiting: 1 });
  await assert.rejects(fourth, OverloadedError);
  release();
  assert.deepEqual(await Promise.all([first, second, third]), [1, 2, 3]);
  assert.equal(peak, 2);
  assert.deepEqual(admission.stats(), { active: 0, waiting: 0 });
});

test('passes a released slot to queued work in FIFO order', async () => {
  const admission = createAdmission({ maxActive: 1, maxWaiting: 2 });
  const order = [];
  let unlock;
  const blocked = new Promise((resolve) => { unlock = resolve; });
  const a = admission.run(async () => { order.push('A'); await blocked; });
  const b = admission.run(async () => { order.push('B'); });
  const c = admission.run(async () => { order.push('C'); });
  assert.deepEqual(admission.stats(), { active: 1, waiting: 2 });
  unlock();
  await Promise.all([a, b, c]);
  assert.deepEqual(order, ['A', 'B', 'C']);
});

test('releases an application slot even after a failed job', async () => {
  const admission = createAdmission({ maxActive: 1, maxWaiting: 0 });
  await assert.rejects(admission.run(() => { throw new Error('query failed'); }), /query failed/);
  assert.equal(await admission.run(async () => 42), 42);
  assert.deepEqual(admission.stats(), { active: 0, waiting: 0 });
});

test('rejects invalid limits and invalid work', async () => {
  assert.throws(() => createAdmission({ maxActive: 0, maxWaiting: 1 }), RangeError);
  assert.throws(() => createAdmission({ maxActive: 1, maxWaiting: -1 }), RangeError);
  const admission = createAdmission({ maxActive: 1, maxWaiting: 0 });
  await assert.rejects(admission.run(null), TypeError);
});
