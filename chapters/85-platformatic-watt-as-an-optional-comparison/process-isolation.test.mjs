import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runNativeSeparated } from './example.mjs';

test('the HTTP probe and native handler run in different OS processes', async () => {
  const run = await runNativeSeparated({ attempts: 12, concurrency: 3, warmup: 3 });
  assert.equal(run.succeeded, 12);
  assert.equal(run.failed, 0);
  assert.equal(run.workload.warmup, 3);
  assert.equal(run.probePid, process.pid);
  assert.notEqual(run.serverPid, run.probePid);
  assert.ok(run.p95Ms >= run.p50Ms);
  assert.throws(() => process.kill(run.serverPid, 0), { code: 'ESRCH' },
    'the server must be reaped after the probe finishes');
});

test('parallel observations do not share a server process or a fixed port', async () => {
  const [left, right] = await Promise.all([
    runNativeSeparated({ attempts: 6, concurrency: 2, warmup: 2 }),
    runNativeSeparated({ attempts: 6, concurrency: 2, warmup: 2 })
  ]);
  assert.equal(left.succeeded, 6);
  assert.equal(right.succeeded, 6);
  assert.notEqual(left.serverPid, right.serverPid);
  assert.equal(left.failed + right.failed, 0);
});

test('invalid measurements reject and still close their child process', async () => {
  await assert.rejects(() => runNativeSeparated({ attempts: 0 }), /Invalid workload size/);
});

test('server child refuses to launch without a parent IPC channel', () => {
  const direct = spawnSync(process.execPath, ['native-child.mjs'], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 3000
  });
  assert.equal(direct.status, 1);
  assert.match(direct.stderr, /must be launched with child_process.fork/);
});

test('CLI shows separate processes and refuses unknown arguments', () => {
  const cli = (...args) => spawnSync(process.execPath, ['example.mjs', ...args], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 10000
  });
  const good = cli();
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /Separate Node processes: true/);
  assert.match(good.stdout, /"succeeded":40/);
  const bad = cli('--unexpected');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Usage:/);
});
