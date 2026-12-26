import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

if (process.argv.length > 3) {
  console.error('Usage: node check.mjs [./solution.js | ./lab-answer.js]');
  process.exit(2);
}
const target = resolve(process.argv[2] ?? './solution.js');
let mapTicketsBounded;
try {
  ({ mapTicketsBounded } = await import(pathToFileURL(target).href));
} catch (error) {
  console.error(`Cannot import ${target}: ${error.message}`);
  process.exit(2);
}

const deferred = () => {
  let release;
  const promise = new Promise((resolveValue) => { release = resolveValue; });
  return { promise, release };
};
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

test('demonstration preserves input order, caps work and cancels a timer', () => {
  const child = spawnSync(process.execPath, ['example.js'], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 4000,
  });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr, '');
  assert.equal(child.stdout,
    'Updated in input order: #42, #17, #9, #5, #21\n' +
    'Highest in-flight count: 2\nCanceled wait: AbortError\n');
});

test('never starts more than the limit and keeps results in input order', async () => {
  const gates = new Map([1, 2, 3, 4].map((id) => [id, deferred()]));
  const started = [];
  let active = 0;
  let peak = 0;
  const pending = mapTicketsBounded([1, 2, 3, 4], async (id) => {
    started.push(id);
    active++;
    peak = Math.max(peak, active);
    try {
      await gates.get(id).promise;
      return `done:${id}`;
    } finally {
      active--;
    }
  }, { concurrency: 2 });
  await flush();
  assert.deepEqual(started, [1, 2]);
  gates.get(2).release();
  await flush();
  assert.deepEqual(started, [1, 2, 3]);
  gates.get(1).release();
  await flush();
  assert.deepEqual(started, [1, 2, 3, 4]);
  gates.get(4).release();
  gates.get(3).release();
  assert.deepEqual(await pending, ['done:1', 'done:2', 'done:3', 'done:4']);
  assert.equal(peak, 2);
  assert.equal(active, 0);
});

test('default concurrency is two; duplicates are separate tasks', async () => {
  const starts = [];
  const gate = deferred();
  const pending = mapTicketsBounded([42, 42, 9], async (id, { index }) => {
    starts.push([id, index]);
    await gate.promise;
    return index;
  });
  await flush();
  assert.deepEqual(starts, [[42, 0], [42, 1]]);
  gate.release();
  assert.deepEqual(await pending, [0, 1, 2]);
  assert.deepEqual(starts, [[42, 0], [42, 1], [9, 2]]);
});

test('empty list resolves to [] without running a handler', async () => {
  assert.deepEqual(await mapTicketsBounded([], () => { throw Error('must not run'); }), []);
});

test('invalid arguments reject before any handler starts', async () => {
  let called = 0;
  const fn = () => { called++; };
  await assert.rejects(mapTicketsBounded('42', fn), TypeError);
  await assert.rejects(mapTicketsBounded([1], null), TypeError);
  await assert.rejects(mapTicketsBounded([1], fn, { signal: {} }), TypeError);
  for (const concurrency of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(mapTicketsBounded([1], fn, { concurrency }), RangeError);
  }
  assert.equal(called, 0);
});

test('already-aborted signal rejects without starting work and keeps the reason', async () => {
  const why = new Error('client gone');
  const controller = new AbortController();
  controller.abort(why);
  let called = false;
  await assert.rejects(mapTicketsBounded([1], () => { called = true; }, { signal: controller.signal }),
    (error) => error === why);
  assert.equal(called, false);
});

test('external abort stops new starts, passes a signal and drains in-flight work', async () => {
  const controller = new AbortController();
  const blocked = deferred();
  const started = [];
  let seenSignal;
  const pending = mapTicketsBounded([1, 2, 3], async (id, { signal }) => {
    started.push(id);
    seenSignal = signal;
    await blocked.promise; // Deliberately ignores cancellation until released.
    return id;
  }, { concurrency: 1, signal: controller.signal });
  await flush();
  assert.deepEqual(started, [1]);
  const reason = new Error('stop now');
  controller.abort(reason);
  assert.equal(seenSignal.aborted, true);
  assert.equal(seenSignal.reason, reason);
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await flush();
  assert.equal(settled, false);
  blocked.release();
  await assert.rejects(pending, (error) => error === reason);
  assert.deepEqual(started, [1]);
});

test('cooperative timer rejects on abort and runner reports original reason', async () => {
  const controller = new AbortController();
  const pending = mapTicketsBounded([1, 2], async (_id, { signal }) => {
    await delay(200, undefined, { signal });
    return 'done';
  }, { concurrency: 1, signal: controller.signal });
  controller.abort('user canceled');
  await assert.rejects(pending, (error) => error === 'user canceled');
});

test('handler failure prevents new tasks, drains already-started handlers, and keeps error', async () => {
  const controller = new AbortController();
  const blocker = deferred();
  const failure = new Error('ticket write failed');
  const started = [];
  let workerSignal;
  const pending = mapTicketsBounded([1, 2, 3, 4], async (id, { signal }) => {
    started.push(id);
    if (id === 1) {
      workerSignal = signal;
      await blocker.promise; // uncooperative in-flight handler
    }
    if (id === 2) throw failure;
    return id;
  }, { concurrency: 2, signal: controller.signal });
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await flush();
  assert.deepEqual(started, [1, 2]);
  assert.equal(workerSignal.aborted, true, 'internal failure must signal siblings before the caller cancels');
  assert.equal(settled, false);
  controller.abort(new Error('later caller cancellation'));
  blocker.release();
  await assert.rejects(pending, (error) => error === failure);
  assert.deepEqual(started, [1, 2]);
});

test('preserves an undefined rejection and stops starting work', async () => {
  const started = [];
  await assert.rejects(mapTicketsBounded([1, 2], (id) => {
    started.push(id);
    return Promise.reject(undefined);
  }, { concurrency: 1 }), reason => reason === undefined);
  assert.deepEqual(started, [1]);
});

test('timed signal aborts long work with TimeoutError as original reason', async () => {
  await assert.rejects(mapTicketsBounded([1], async (_id, { signal }) => {
    await delay(200, null, { signal });
  }, { signal: AbortSignal.timeout(15) }), (error) => error.name === 'TimeoutError');
});

test('allSettled collects both outcomes without cancelling sibling work', async () => {
  const outcomes = await Promise.allSettled([Promise.resolve('ok'), Promise.reject(Error('no'))]);
  assert.equal(outcomes[0].status, 'fulfilled');
  assert.equal(outcomes[1].status, 'rejected');
});
