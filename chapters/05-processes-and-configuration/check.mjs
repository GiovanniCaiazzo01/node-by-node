import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import test from 'node:test';
import process from 'node:process';
import { readConfig } from './config.js';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const answer = resolve(cwd, process.argv[2] ?? './solution.js');
const valid = { SUPPORT_DESK_NAME: 'Help Desk', BATCH_SIZE: '7', DRY_RUN: 'false' };

function run(file, env, args = []) {
  const result = spawnSync(process.execPath, [...args, file], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 12000,
  });
  if (result.error) throw result.error;
  return result;
}

test('configuration is parsed into typed values without changing its input', () => {
  const input = { SUPPORT_DESK_NAME: '  Help Desk  ' };
  assert.deepEqual(readConfig(input), { name: 'Help Desk', batchSize: 3, dryRun: true });
  assert.deepEqual(input, { SUPPORT_DESK_NAME: '  Help Desk  ' });
  assert.deepEqual(readConfig(valid), { name: 'Help Desk', batchSize: 7, dryRun: false });
});

test('missing or invalid configuration is rejected, not silently coerced', () => {
  const invalid = [
    [{}, /SUPPORT_DESK_NAME/],
    [{ SUPPORT_DESK_NAME: '   ' }, /SUPPORT_DESK_NAME/],
    [{ ...valid, BATCH_SIZE: '0' }, /BATCH_SIZE/],
    [{ ...valid, BATCH_SIZE: '-3' }, /BATCH_SIZE/],
    [{ ...valid, BATCH_SIZE: '1.5' }, /BATCH_SIZE/],
    [{ ...valid, BATCH_SIZE: '07' }, /BATCH_SIZE/],
    [{ ...valid, BATCH_SIZE: '21' }, /BATCH_SIZE/],
    [{ ...valid, BATCH_SIZE: '9999999999999999999999999' }, /BATCH_SIZE/],
    [{ ...valid, DRY_RUN: 'TRUE' }, /DRY_RUN/],
  ];
  for (const [input, message] of invalid) {
    assert.throws(() => readConfig(input), message);
  }
});

test('example succeeds with valid config and exits nonzero when config is missing', () => {
  const ok = run('example.js', valid);
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, 'Queue: Help Desk\nBatch size: 7\nDry run: no\n');

  const missing = run('example.js', {});
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /Configuration error: SUPPORT_DESK_NAME is required/);
});

test('example.env is read by Node before startup; inherited values take precedence', () => {
  const fromFile = run('example.js', {}, ['--env-file=example.env']);
  assert.equal(fromFile.status, 0);
  assert.equal(fromFile.stdout, 'Queue: Demo queue\nBatch size: 4\nDry run: yes\n');

  const fromEnvironment = run('example.js', { SUPPORT_DESK_NAME: 'Override' }, ['--env-file=example.env']);
  assert.equal(fromEnvironment.status, 0);
  assert.match(fromEnvironment.stdout, /^Queue: Override\n/);
});

test('lab solution prints the requested plan and rejects bad values', () => {
  const ok = run(answer, valid);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout, 'Plan for Help Desk: 7 ticket(s); dry run: no\n');
  assert.equal(ok.stderr, '');

  const defaults = run(answer, { SUPPORT_DESK_NAME: 'Small queue' });
  assert.equal(defaults.status, 0, defaults.stderr);
  assert.equal(defaults.stdout, 'Plan for Small queue: 3 ticket(s); dry run: yes\n');

  for (const badEnv of [{}, { ...valid, BATCH_SIZE: '21' }, { ...valid, DRY_RUN: 'YES' }]) {
    const bad = run(answer, { ...badEnv, PRIVATE_TOKEN: 'do-not-print-this-token' });
    assert.equal(bad.status, 1, bad.stderr);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /^Configuration error: /);
    assert.doesNotMatch(bad.stderr, /do-not-print-this-token/);
  }
});

async function checkSignal(signal) {
  return await new Promise((resolvePromise, reject) => {
    let stdout = '';
    let stderr = '';
    let signalled = false;
    let finished = false;
    const child = spawn(process.execPath, ['worker.js'], {
      cwd,
      env: { SUPPORT_DESK_NAME: 'Help Desk' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timeout = setTimeout(() => {
      if (finished) return;
      child.kill('SIGKILL');
      reject(new Error(`Worker did not stop after ${signal}`));
    }, 12000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (!signalled && stdout.includes('READY: Help Desk\n')) {
        signalled = true;
        child.kill(signal);
      }
    });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on('close', (code, exitSignal) => {
      finished = true;
      clearTimeout(timeout);
      try {
        assert.equal(signalled, true);
        assert.equal(code, 0);
        assert.equal(exitSignal, null);
        assert.equal(stderr, '');
        assert.match(stdout, new RegExp(`Stopped after ${signal}`));
        resolvePromise();
      } catch (error) { reject(error); }
    });
  });
}

test('SIGTERM stops the worker after its ready message', { skip: process.platform === 'win32' }, async () => {
  await checkSignal('SIGTERM');
});

test('SIGINT stops the worker after its ready message', { skip: process.platform === 'win32' }, async () => {
  await checkSignal('SIGINT');
});
