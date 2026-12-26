import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replacementsNeeded } from './plan.mjs';
import { runScenario } from './example.mjs';

const inputs = (desired, live, remainingRestarts, shuttingDown) => ({ desired, live, remainingRestarts, shuttingDown });

test('replace a missing worker only while running', () => {
  assert.equal(replacementsNeeded(inputs(2, 1, 1, false)), 1);
  assert.equal(replacementsNeeded(inputs(2, 1, 1, true)), 0);
});

test('do not replace healthy workers or workers after a restart budget is exhausted', () => {
  assert.equal(replacementsNeeded(inputs(2, 2, 5, false)), 0);
  assert.equal(replacementsNeeded(inputs(2, 1, 0, false)), 0);
});

test('cap replacements to remaining budget', () => {
  assert.equal(replacementsNeeded(inputs(4, 1, 2, false)), 2);
});

test('reject invalid worker counts and shutdown flags', () => {
  for (const params of [inputs(0, 0, 1, false), inputs(2, -1, 1, false), inputs(2, 3, 1, false),
    inputs(2, 1, -1, false), inputs(33, 1, 1, false), inputs(2, 1, 1, 0),
    inputs(2, Number.MAX_SAFE_INTEGER + 1, 1, false)]) {
    assert.throws(() => replacementsNeeded(params), RangeError);
  }
});

test('real cluster workers share HTTP port, keep independent counters and replace a failed worker', { timeout: 15_000 }, async () => {
  const report = await runScenario();
  assert.equal(report.portShared, true);
  assert.equal(report.firstPids.length, 2);
  assert.equal(report.handledBefore.reduce((a, b) => a + b, 0), 8);
  assert.equal(report.replacementStartsAtZero, true);
  assert.notEqual(report.failedPid, report.newPid);
  assert.equal(report.httpAfterRestart, 200);
});

test('the standalone example runs from a path with spaces and a hash', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'node-by-node-ch77-'));
  try {
    const dir = join(scratch, 'course copy #77');
    await mkdir(dir);
    for (const file of ['example.mjs', 'cluster-service.mjs', 'plan.mjs']) {
      await copyFile(new URL(file, import.meta.url), join(dir, file));
    }
    const result = spawnSync(process.execPath, ['example.mjs'], { cwd: dir, encoding: 'utf8', timeout: 12_000 });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^RESULT .*"httpAfterRestart":200/m);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('real candidate checker accepts reference and rejects broken starter and bad CLI', () => {
  const run = (args) => spawnSync(process.execPath, ['check.mjs', ...args], { cwd: new URL('.', import.meta.url), encoding: 'utf8', timeout: 4_000 });
  const good = run(['solution.mjs']);
  assert.equal(good.status, 0, good.stderr);
  const bad = run(['starter.mjs']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Shutdown must never restart workers/);
  const usage = run([]);
  assert.equal(usage.status, 2);
});
