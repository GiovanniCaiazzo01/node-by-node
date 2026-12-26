import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { countPrimes } from './prime.js';

const { runPrimeJob } = await import(pathToFileURL(resolve(process.argv[2] ?? './runner.js')).href);
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
function fake() {
  const w = new EventEmitter();
  w.requests = [];
  w.closed = 0;
  w.postMessage = (message) => w.requests.push(message);
  w.terminate = async () => { w.closed++; return 0; };
  return w;
}

test('known synchronous counts', () => assert.deepEqual([2, 10, 25].map(countPrimes), [1, 4, 9]));
test('real Worker returns a correct count', async () => assert.equal(await runPrimeJob(50_000), countPrimes(50_000)));
test('rejects invalid work before making a Worker', async () => {
  let started = 0;
  for (const value of [1, 2.5, '10', 2_000_001, NaN]) {
    await assert.rejects(runPrimeJob(value, { makeWorker: () => { started++; return fake(); } }), RangeError);
  }
  await assert.rejects(runPrimeJob(25, { makeWorker: 17 }), TypeError);
  assert.equal(started, 0);
});
test('posts one job and accepts a matching reply', async () => {
  const w = fake();
  const result = runPrimeJob(25, { makeWorker: () => w });
  void result.catch(() => {});
  assert.deepEqual(w.requests, [{ index: 0, limit: 25 }]);
  w.emit('message', { index: 0, count: 9 });
  assert.equal(await result, 9);
  assert.equal(w.closed, 1);
  assert.equal(w.listenerCount('message'), 0);
});
test('handles late Worker errors until asynchronous termination settles', async () => {
  const w = fake();
  let lateErrorHandled = false;
  w.terminate = () => new Promise((resolve) => {
    w.closed++;
    setImmediate(() => {
      try {
        w.emit('error', new Error('late worker failure'));
        lateErrorHandled = true;
      } catch {
        lateErrorHandled = false;
      }
      resolve(1);
    });
  });
  const result = runPrimeJob(25, { makeWorker: () => w });
  w.emit('message', { index: 0, count: 9 });
  assert.equal(await result, 9);
  assert.equal(w.closed, 1);
  assert.equal(lateErrorHandled, true, 'error events remain handled during termination');
  for (const event of ['message', 'error', 'exit']) assert.equal(w.listenerCount(event), 0);
});
test('rejects wrong reply indexes or counts and cleans up', async () => {
  for (const message of [{ index: 99, count: 9 }, { index: 0, count: -1 }, { index: 0, count: 1.5 }]) {
    const w = fake();
    const result = runPrimeJob(25, { makeWorker: () => w });
    void result.catch(() => {});
    w.emit('message', message);
    await assert.rejects(result);
    assert.equal(w.closed, 1);
    for (const event of ['message', 'error', 'exit']) assert.equal(w.listenerCount(event), 0);
  }
});
test('rejects a Worker error and terminates it', async () => {
  const w = fake();
  const result = runPrimeJob(25, { makeWorker: () => w });
  void result.catch(() => {});
  w.emit('error', new Error('crashed'));
  await assert.rejects(result);
  assert.equal(w.closed, 1);
});
test('rejects an early exit', async () => {
  const w = fake();
  const result = runPrimeJob(25, { makeWorker: () => w });
  void result.catch(() => {});
  w.emit('exit', 2);
  await assert.rejects(result);
  assert.equal(w.closed, 1);
});
test('rejects a postMessage failure and terminates', async () => {
  const w = fake();
  w.postMessage = () => { throw new Error('not cloneable'); };
  await assert.rejects(runPrimeJob(25, { makeWorker: () => w }));
  assert.equal(w.closed, 1);
});
test('preserves an undefined job failure even if termination also fails', async () => {
  const w = fake();
  w.postMessage = () => { throw undefined; };
  w.terminate = async () => { w.closed++; throw new Error('termination failed'); };
  await assert.rejects(runPrimeJob(25, { makeWorker: () => w }), reason => reason === undefined);
  assert.equal(w.closed, 1);
  for (const event of ['message', 'error', 'exit']) assert.equal(w.listenerCount(event), 0);
});
test('example reports correct results', () => {
  const stdout = execFileSync(process.execPath, ['example.js'], { cwd: new URL('.', import.meta.url), encoding: 'utf8' });
  assert.match(stdout, /Same result: true/);
  assert.match(stdout, /Primes up to 50,000: 5133/);
});
let failed = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log('PASS', name); }
  catch (error) { failed++; console.error('FAIL', name, error); }
}
console.log(`${tests.length - failed}/${tests.length} passed`);
if (failed) process.exitCode = 1;
