import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runProcessDemo } from './process-demo.mjs';

test('real child process links HTTP spans with explicit W3C traceparent propagation', async () => {
  const run = await runProcessDemo();
  assert.deepEqual(run.statuses, [200, 200]);
  assert.equal(run.malformedStatus, 200);
  assert.notEqual(run.childPid, run.parentPid);
  assert.equal(run.apiSpans.length, 2);
  assert.equal(run.lookupSpans.length, 3);
  const roots = run.apiSpans.map(item => item.span);
  assert.equal(new Set(roots.map(root => root.traceId)).size, 2);
  for (const { pid, span } of run.lookupSpans.slice(0, 2)) {
    assert.equal(pid, run.childPid);
    assert.ok(roots.some(root => root.traceId === span.traceId && root.spanId === span.parentSpanId));
  }
  assert.ok(roots.every(root => root.traceId !== run.forgedTraceId && root.parentSpanId === null));
  assert.equal(run.lookupSpans[2].span.parentSpanId, null);
  assert.ok(roots.every(root => root.traceId !== run.lookupSpans[2].span.traceId));
});

test('omitting propagation breaks parent-child links even though both HTTP calls succeed', async () => {
  const run = await runProcessDemo({ forwardTraceparent: false });
  assert.deepEqual(run.statuses, [200, 200]);
  assert.equal(run.lookupSpans.length, 3);
  assert.ok(run.lookupSpans.every(item => item.span.parentSpanId === null));
  const rootIds = new Set(run.apiSpans.map(item => item.span.traceId));
  assert.ok(run.lookupSpans.every(item => !rootIds.has(item.span.traceId)));
});

test('CLI reports linked and unlinked process observations, and rejects misuse', () => {
  const run = (...args) => spawnSync(process.execPath, ['process-demo.mjs', ...args], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 12000
  });
  const good = run();
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /separate OS processes: true/);
  assert.match(good.stdout, /downstream spans linked to API parents: true/);
  const omitted = run('--omit-traceparent');
  assert.equal(omitted.status, 0, omitted.stderr);
  assert.match(omitted.stdout, /downstream spans linked to API parents: false/);
  const misuse = run('--unknown');
  assert.equal(misuse.status, 2);
});
