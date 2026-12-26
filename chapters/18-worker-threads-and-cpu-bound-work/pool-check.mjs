import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Worker } from 'node:worker_threads';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { countPrimes } from './prime.js';

const { runPrimeBatch } = await import(pathToFileURL(resolve(process.argv[2] ?? './pool.js')).href);
const cases = [];
function test(name, fn) { cases.push([name, fn]); }
function fake() {
  const worker = new EventEmitter();
  worker.requests = [];
  worker.closed = 0;
  worker.postMessage = (data) => { worker.requests.push(data); };
  worker.terminate = async () => { worker.closed++; return 1; };
  return worker;
}
function assertClean(workers) {
  for (const w of workers) {
    assert.equal(w.closed, 1, 'each Worker should terminate exactly once');
    for (const name of ['message', 'error', 'exit', 'messageerror']) {
      assert.equal(w.listenerCount(name), 0, `${name} listener leaked`);
    }
  }
}

test('real Workers calculate ordered results and reuse at most two Workers', async () => {
  let constructed = 0;
  const limits = [65_000, 90_000, 45_000, 75_000, 50_000];
  const actual = await runPrimeBatch(limits, {
    size: 2,
    makeWorker: () => { constructed++; return new Worker(new URL('./prime-worker.js', import.meta.url)); },
  });
  assert.deepEqual(actual, limits.map(countPrimes));
  assert.equal(constructed, 2);
});
test('empty batch returns an empty array without creating Workers', async () => {
  assert.deepEqual(await runPrimeBatch([], { makeWorker: () => { throw new Error('not needed'); } }), []);
});
test('input and options are validated before creating any Workers', async () => {
  let started = 0;
  const makeWorker = () => { started++; return fake(); };
  for (const bad of [null, 'hi', [1], [2.5], [2_000_001], ['10'], Array(2), Array(65).fill(2)]) {
    await assert.rejects(runPrimeBatch(bad, { makeWorker }), RangeError);
  }
  for (const size of [0, 5, 1.2, NaN, '2']) {
    await assert.rejects(runPrimeBatch([2], { size, makeWorker }), RangeError);
  }
  await assert.rejects(runPrimeBatch([2], { signal: {}, makeWorker }), TypeError);
  await assert.rejects(runPrimeBatch([2], { makeWorker: null }), TypeError);
  assert.equal(started, 0);
});
test('each Worker gets one job at a time, with stable result indexes', async () => {
  const workers = [fake(), fake()];
  let created = 0;
  const promise = runPrimeBatch([10, 25, 12, 50, 2], {
    size: 2, makeWorker: () => workers[created++],
  });
  void promise.catch(() => {});
  assert.equal(created, 2);
  assert.deepEqual(workers.map((w) => w.requests), [[{ index: 0, limit: 10 }], [{ index: 1, limit: 25 }]]);
  workers[1].emit('message', { index: 1, count: 9 });
  assert.deepEqual(workers[1].requests[1], { index: 2, limit: 12 });
  workers[0].emit('message', { index: 0, count: 4 });
  assert.deepEqual(workers[0].requests[1], { index: 3, limit: 50 });
  workers[0].emit('message', { index: 3, count: 15 });
  assert.deepEqual(workers[0].requests[2], { index: 4, limit: 2 });
  workers[1].emit('message', { index: 2, count: 5 });
  workers[0].emit('message', { index: 4, count: 1 });
  assert.deepEqual(await promise, [4, 9, 5, 15, 1]);
  assertClean(workers);
});
test('one Worker is enough and is reused for all jobs', async () => {
  const worker = fake();
  const pending = runPrimeBatch([2, 10, 25], { size: 1, makeWorker: () => worker });
  void pending.catch(() => {});
  for (const [index, count] of [[0, 1], [1, 4], [2, 9]]) {
    assert.equal(worker.requests[index].index, index);
    worker.emit('message', { index, count });
  }
  assert.deepEqual(await pending, [1, 4, 9]);
  assert.equal(worker.requests.length, 3);
  assertClean([worker]);
});
test('a pre-aborted signal prevents any Worker creation', async () => {
  const ctrl = new AbortController(); ctrl.abort();
  await assert.rejects(runPrimeBatch([2], { signal: ctrl.signal, makeWorker: () => { throw new Error('unexpected Worker'); } }),
    { name: 'AbortError' });
});
test('cancellation during work stops dispatch and terminates all Workers', async () => {
  const ctrl = new AbortController();
  const workers = [fake(), fake()]; let i = 0;
  const pending = runPrimeBatch([10, 20, 30, 40], { size: 2, signal: ctrl.signal, makeWorker: () => workers[i++] });
  void pending.catch(() => {});
  ctrl.abort();
  workers[0].emit('message', { index: 0, count: 4 }); // Late reply must not schedule more work.
  workers[1].emit('error', new Error('late worker error')); // Still handled during shutdown.
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(workers.map((w) => w.requests.length), [1, 1]);
  assertClean(workers);
});
test('cancellation during factory creation cleans up the returned Worker', async () => {
  const ctrl = new AbortController();
  const worker = fake();
  let created = 0;
  await assert.rejects(runPrimeBatch([10, 25], {
    signal: ctrl.signal,
    makeWorker() {
      created++;
      ctrl.abort();
      return worker;
    },
  }), { name: 'AbortError' });
  assert.equal(created, 1);
  assert.deepEqual(worker.requests, []);
  assertClean([worker]);
});
test('successful batch waits for asynchronous Worker termination', async () => {
  const worker = fake();
  let release;
  worker.terminate = () => { worker.closed++; return new Promise((resolve) => { release = resolve; }); };
  let settled = false;
  const pending = runPrimeBatch([2], { makeWorker: () => worker }).then((value) => { settled = true; return value; });
  void pending.catch(() => {});
  worker.emit('message', { index: 0, count: 1 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  assert.equal(worker.closed, 1);
  release(1);
  assert.deepEqual(await pending, [1]);
  assertClean([worker]);
});
test('wrong job identity or invalid count rejects the full batch', async () => {
  for (const message of [{ index: 9, count: 1 }, { index: 0, count: -1 }, { index: 0, count: '4' }]) {
    const workers = [fake(), fake()]; let i = 0;
    const pending = runPrimeBatch([10, 25, 12], { size: 2, makeWorker: () => workers[i++] });
    void pending.catch(() => {});
    workers[0].emit('message', message);
    await assert.rejects(pending, /Unexpected worker response/);
    assert.equal(workers.reduce((n, w) => n + w.requests.length, 0), 2);
    assertClean(workers);
  }
});
test('a Worker error and early exit each reject and release the pool', async () => {
  for (const [event, value, expected] of [
    ['error', new Error('worker crash'), /worker crash/],
    ['exit', 2, /exited.*2/],
    ['messageerror', new Error('decode failed'), /decode failed/],
  ]) {
    const workers = [fake(), fake()]; let i = 0;
    const pending = runPrimeBatch([10, 25, 12], { size: 2, makeWorker: () => workers[i++] });
    void pending.catch(() => {});
    workers[1].emit(event, value);
    await assert.rejects(pending, expected);
    assertClean(workers);
  }
});
test('postMessage error rejects and prevents queued work', async () => {
  const worker = fake();
  worker.postMessage = () => { throw new Error('send failed'); };
  await assert.rejects(runPrimeBatch([10, 25], { size: 1, makeWorker: () => worker }), /send failed/);
  assertClean([worker]);
});
test('an undefined job failure rejects even if termination also fails', async () => {
  const worker = fake();
  worker.postMessage = () => { throw undefined; };
  worker.terminate = async () => { worker.closed++; throw new Error('termination failed'); };
  await assert.rejects(runPrimeBatch([10, 25], { size: 1, makeWorker: () => worker }), reason => reason === undefined);
  assertClean([worker]);
});
test('factory failure shuts down Workers already constructed', async () => {
  const worker = fake(); let i = 0;
  await assert.rejects(runPrimeBatch([10, 25], {
    size: 2,
    makeWorker: () => { if (i++ === 0) return worker; throw new Error('cannot create worker'); },
  }), /cannot create worker/);
  assert.equal(worker.requests.length, 0);
  assertClean([worker]);
});
test('cleanup error rejects success but preserves original job failure', async () => {
  const worker = fake();
  worker.terminate = async () => { worker.closed++; throw new Error('termination failed'); };
  const successful = runPrimeBatch([2], { makeWorker: () => worker });
  void successful.catch(() => {});
  worker.emit('message', { index: 0, count: 1 });
  await assert.rejects(successful, /termination failed/);
  assertClean([worker]);
  const other = fake();
  other.terminate = async () => { other.closed++; throw new Error('termination failed'); };
  const failed = runPrimeBatch([2], { makeWorker: () => other });
  void failed.catch(() => {});
  other.emit('message', { index: 99, count: 1 });
  await assert.rejects(failed, /Unexpected worker response/);
  assertClean([other]);
});
let failures = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log('PASS', name); }
  catch (error) { failures++; console.error('FAIL', name, error); }
}
console.log(`${cases.length - failures}/${cases.length} passed`);
if (failures) process.exitCode = 1;
