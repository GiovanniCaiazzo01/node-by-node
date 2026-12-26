import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chooseConsumer } from './capacity.mjs';
import { runFleet } from './fleet.mjs';
import { localRedis, runQueue } from './guard.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));

test('local slots are available but a full shared budget blocks dispatch', () => {
  assert.equal(chooseConsumer({ active: [2, 1], localLimit: 2, globalLimit: 3 }), null);
  assert.equal(chooseConsumer({ active: [2, 0], localLimit: 2, globalLimit: 3 }), 1);
});

test('a reduced budget stops new starts without assuming jobs were cancelled', () => {
  assert.equal(chooseConsumer({ active: [2, 1], localLimit: 2, globalLimit: 2 }), null);
});

test('chooses the least occupied eligible process, breaking ties by index', () => {
  assert.equal(chooseConsumer({ active: [1, 0, 1], localLimit: 2, globalLimit: 5 }), 1);
  assert.equal(chooseConsumer({ active: [1, 1], localLimit: 2, globalLimit: 5 }), 0);
});

test('rejects negative, fractional, inconsistent and zero capacity snapshots', () => {
  for (const s of [
    { active: [-1], localLimit: 2, globalLimit: 3 },
    { active: [3], localLimit: 2, globalLimit: 3 },
    { active: [1.2], localLimit: 2, globalLimit: 3 },
    { active: [], localLimit: 2, globalLimit: 3 },
    { active: [1], localLimit: 0, globalLimit: 3 },
    { active: [1], localLimit: 2, globalLimit: 0 },
  ]) assert.throws(() => chooseConsumer(s), RangeError);
});

test('two real Node processes honor the combined budget during asynchronous work', async () => {
  const result = await runFleet({ jobs: 8, delayMs: 50 });
  assert.equal(result.completed, 8);
  assert.equal(new Set(result.consumerPids).size, 2);
  assert.equal(result.peakActive, 3);
  assert.ok(result.peakByConsumer.every(n => n >= 1 && n <= 2));
});

test('a single offered job is completed without filling every capacity slot', async () => {
  const result = await runFleet({ jobs: 1, delayMs: 10 });
  assert.equal(result.completed, 1);
  assert.equal(result.peakActive, 1);
});

test('a failed child startup keeps the original error and clears readiness timers', () => {
  const run = spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import assert from 'node:assert/strict';
    import { fileURLToPath } from 'node:url';
    import { runFleet } from './fleet.mjs';
    process.execPath = fileURLToPath(new URL('./missing-consumer-executable', import.meta.url));
    await assert.rejects(runFleet({ jobs: 1 }), { code: 'ENOENT' });
    assert.ok(!process.getActiveResourcesInfo().includes('Timeout'), 'clear readiness timers after startup failure');
  `], { cwd: dir, encoding: 'utf8', timeout: 5_000 });
  assert.equal(run.error, undefined);
  assert.equal(run.status, 0, run.stderr);
});

test('demo does not accept unbounded work or invalid duration', async () => {
  await assert.rejects(runFleet({ jobs: 33 }), RangeError);
  await assert.rejects(runFleet({ delayMs: 0 }), RangeError);
});

test('candidate checker rejects missing argument and flawed starter for the intended rule', () => {
  const noArgs = spawnSync(process.execPath, ['check.mjs'], { cwd: dir, encoding: 'utf8', timeout: 3_000 });
  assert.equal(noArgs.status, 2);
  const bad = spawnSync(process.execPath, ['check.mjs', 'starter.mjs'], { cwd: dir, encoding: 'utf8', timeout: 3_000 });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Wrong dispatch/);
  assert.match(bad.stderr, /"active":\[2,1\]/);
  const good = spawnSync(process.execPath, ['check.mjs', 'solution.mjs'], { cwd: dir, encoding: 'utf8', timeout: 3_000 });
  assert.equal(good.status, 0, good.stderr);
});


test('live integration is restricted to the disposable Redis address and run-scoped queue', () => {
  assert.deepEqual(localRedis('redis://127.0.0.1:16379'), { host: '127.0.0.1', port: 16379 });
  assert.throws(() => localRedis('redis://example.org:6379'));
  assert.equal(runQueue('desk-ch81-' + 'a'.repeat(32)), 'desk-ch81-' + 'a'.repeat(32));
  assert.throws(() => runQueue('production-notifications'));
});
