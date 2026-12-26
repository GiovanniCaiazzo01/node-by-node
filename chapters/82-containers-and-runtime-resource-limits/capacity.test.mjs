import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpuQuotaCores, chooseWorkerCount } from './capacity.mjs';

const params = (cpuMax, availableParallelism = 8, configuredCap = 6) =>
  ({ cpuMax, availableParallelism, configuredCap });

test('cgroup v2 CPU quota is a ratio, not a core count', () => {
  assert.equal(cpuQuotaCores('150000 100000\n'), 1.5);
  assert.equal(cpuQuotaCores('50000 100000'), 0.5);
  assert.equal(cpuQuotaCores('max 100000'), null);
});

test('quota, affinity estimate and operator cap are separate ceilings', () => {
  assert.equal(chooseWorkerCount(params('150000 100000')), 1);
  assert.equal(chooseWorkerCount(params('50000 100000')), 1);
  assert.equal(chooseWorkerCount(params('300000 100000')), 3);
  assert.equal(chooseWorkerCount(params('300000 100000', 2)), 2);
  assert.equal(chooseWorkerCount(params('max 100000', 8, 2)), 2);
  assert.equal(chooseWorkerCount(params(null)), 6);
});

test('malformed cgroup data is rejected, not treated as unlimited', () => {
  for (const value of ['abc', '100000', '-1 100000', '0 100000', '100000 0', '1.5 100000', '9007199254740992 100000']) {
    assert.throws(() => cpuQuotaCores(value));
  }
});

test('invalid parallelism and configured caps are rejected', () => {
  for (const state of [params(null, 0), params(null, 3, 0), params(null, 2.5), params(null, 3, Infinity)]) {
    assert.throws(() => chooseWorkerCount(state));
  }
});

test('SIGTERM reaches the Node process and it exits after cleanup', { skip: process.platform === 'win32' }, async () => {
  const childPath = fileURLToPath(new URL('./signal-demo.mjs', import.meta.url));
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [childPath], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let sent = false;
    const watchdog = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('signal demo timed out')); }, 3000);
    child.stdout.on('data', chunk => {
      output += chunk;
      if (!sent && output.includes('ready')) { sent = true; child.kill('SIGTERM'); }
    });
    child.once('error', error => { clearTimeout(watchdog); reject(error); });
    child.once('close', (code, signal) => {
      clearTimeout(watchdog);
      try {
        assert.equal(code, 0);
        assert.equal(signal, null);
        assert.match(output, /stopped after SIGTERM/);
        resolve();
      } catch (error) { reject(error); }
    });
  });
});

test('checker accepts the solution and detects the intentional 1.5-CPU bug', async () => {
  const checker = fileURLToPath(new URL('./check.mjs', import.meta.url));
  const run = async file => {
    const child = spawn(process.execPath, [checker, fileURLToPath(new URL(file, import.meta.url))]);
    return await new Promise((resolve, reject) => {
      let output = '';
      child.stdout.on('data', d => { output += d; });
      child.stderr.on('data', d => { output += d; });
      child.once('error', reject);
      child.once('exit', code => resolve({ code, output }));
    });
  };
  assert.equal((await run('./solution.mjs')).code, 0);
  const failure = await run('./starter.mjs');
  assert.equal(failure.code, 1);
  assert.match(failure.output, /150000 100000/);
});
