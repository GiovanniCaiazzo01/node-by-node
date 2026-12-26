import test from 'node:test';
import assert from 'node:assert/strict';
import { runProcessDemo } from './process-demo.mjs';

test('stopped real lookup process yields failed API spans for HTTP 502', async () => {
  const result = await runProcessDemo({ lookupOffline: true });
  assert.notEqual(result.childPid, result.parentPid);
  assert.deepEqual(result.statuses, [502, 502]);
  assert.equal(result.lookupSpans.length, 0);
  assert.equal(result.malformedStatus, null);
  assert.deepEqual(result.apiSpans.map(({ span }) => span.status), ['error', 'error']);
});

test('offline flag validates its type before starting any child', async () => {
  await assert.rejects(() => runProcessDemo({ lookupOffline: 'yes' }), /lookupOffline must be boolean/);
});

test('CLI offline drill shows two failed spans and no fake downstream telemetry', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = spawnSync(process.execPath, ['process-demo.mjs', '--lookup-offline'], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 12000
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /HTTP statuses: 502, 502/);
  assert.match(run.stdout, /separate OS processes: true/);
  assert.match(run.stdout, /downstream spans: 0/);
  assert.match(run.stdout, /failed API spans: 2/);
});
