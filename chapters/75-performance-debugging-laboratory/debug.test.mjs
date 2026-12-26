import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTicketView as before } from './baseline.mjs';
import { loadTicketView as after } from './solution.mjs';
import { startScenario } from './service.mjs';
import { runBatch } from '../67-performance-experiments-and-baselines/load.mjs';
import { summarizeMeasured } from '../67-performance-experiments-and-baselines/baseline.mjs';

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test('optimized version starts independent reads before either completes', async () => {
  const hold = deferred();
  const called = [];
  const task = after(101, {
    loadTicket: async id => { called.push(`ticket:${id}`); await hold.promise; return { id, title: 'T' }; },
    loadActivity: async id => { called.push(`activity:${id}`); await hold.promise; return { commentCount: 2 }; },
  });
  assert.deepEqual(called, ['ticket:101', 'activity:101']);
  hold.resolve();
  assert.deepEqual(await task, { id: 101, title: 'T', commentCount: 2 });
});

test('baseline has sequential waiting: a useful negative control', async () => {
  const hold = deferred();
  const called = [];
  const task = before(101, {
    loadTicket: async id => { called.push(`ticket:${id}`); await hold.promise; return { id, title: 'T' }; },
    loadActivity: async id => { called.push(`activity:${id}`); return { commentCount: 2 }; },
  });
  assert.deepEqual(called, ['ticket:101']);
  hold.resolve();
  await task;
  assert.deepEqual(called, ['ticket:101', 'activity:101']);
});

test('both variants preserve business result and dependency failure', async () => {
  for (const fn of [before, after]) {
    assert.deepEqual(await fn(101, {
      loadTicket: async id => ({ id, title: 'T' }),
      loadActivity: async () => ({ commentCount: 2 }),
    }), { id: 101, title: 'T', commentCount: 2 });
    await assert.rejects(fn(101, {
      loadTicket: async id => ({ id, title: 'T' }),
      loadActivity: async () => { throw new Error('down'); },
    }), /down/);
  }
});

test('loopback HTTP returns equal views and 502 for an unavailable dependency', async () => {
  const demo = await startScenario({ delayMs: 5 });
  try {
    const views = [];
    for (const mode of ['before', 'after']) {
      const response = await fetch(`${demo.apiUrl}/tickets/101/view?mode=${mode}`);
      assert.equal(response.status, 200);
      views.push(await response.json());
      const failed = await fetch(`${demo.apiUrl}/tickets/101/view?mode=${mode}&fail=1`);
      assert.equal(failed.status, 502);
      assert.deepEqual(await failed.json(), { error: 'dependency_failed' });
    }
    assert.deepEqual(views[0], views[1]);
    assert.equal(demo.snapshot().active, 0);
  } finally { await demo.close(); }
});

test('loopback load is measured, warm-up excluded, and downstream calls counted', async () => {
  const demo = await startScenario({ delayMs: 5 });
  try {
    const url = `${demo.apiUrl}/tickets/101/view?mode=after`;
    const warmup = await runBatch({ url, count: 3, concurrency: 2 });
    assert.equal(warmup.samples.length, 3);
    demo.reset();
    const measured = await runBatch({ url, count: 6, concurrency: 2 });
    const summary = summarizeMeasured(measured.samples, measured.elapsedMs);
    assert.equal(summary.attempts, 6);
    assert.equal(summary.failures, 0);
    assert.equal(demo.snapshot().calls, 12); // Two reads per measured request.
    assert.equal(demo.snapshot().active, 0);
  } finally { await demo.close(); }
});

test('mode and path validation avoid unknown work', async () => {
  const demo = await startScenario({ delayMs: 5 });
  try {
    for (const [path, status] of [['/tickets/101/view?mode=other', 400], ['/missing', 404]]) {
      const response = await fetch(`${demo.apiUrl}${path}`);
      assert.equal(response.status, status);
      await response.arrayBuffer();
    }
    assert.equal(demo.snapshot().calls, 0);
  } finally { await demo.close(); }
});

test('invalid demo timing configuration is rejected', async () => {
  await assert.rejects(startScenario({ delayMs: 0 }), RangeError);
  await assert.rejects(startScenario({ delayMs: 201 }), RangeError);
});
