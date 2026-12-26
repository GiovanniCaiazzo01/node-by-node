import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';

if (process.argv.length > 3) {
  console.error('Usage: node check.mjs [./solution.js | ./lab-answer.js]');
  process.exit(2);
}

const target = resolve(process.argv[2] ?? './solution.js');
let processTicketUpdates;
try {
  ({ processTicketUpdates } = await import(pathToFileURL(target).href));
} catch (error) {
  console.error(`Cannot import ${target}: ${error.message}`);
  process.exit(2);
}

function runDemo(file) {
  return spawnSync(process.execPath, [file], {
    cwd: import.meta.dirname,
    encoding: 'utf8',
    timeout: 4000,
  });
}

function lines(output) {
  return output.trim().split(/\r?\n/);
}

test('CommonJS: nextTick drains before the promise and queued microtask', () => {
  const child = runDemo('order.cjs');
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(lines(child.stdout), [
    'script: start', 'script: end', 'nextTick: callback',
    'promise: then', 'microtask: queued', 'timer: callback',
  ]);
});

test('ES module: already in microtask processing, nextTick comes later', () => {
  const child = runDemo('order.mjs');
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(lines(child.stdout), [
    'script: start', 'script: end', 'promise: then',
    'microtask: queued', 'nextTick: callback', 'timer: callback',
  ]);
});

test('bounded microtask chain completes before timer callback', () => {
  const child = runDemo('starvation.mjs');
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(lines(child.stdout), [
    'script: scheduled work', 'microtasks: completed 500', 'timer: finally ran',
  ]);
});

test('processes all ticket IDs in order and returns their count', async () => {
  const seen = [];
  const result = await processTicketUpdates([42, 17, 42, 9, 5], (id) => { seen.push(id); });
  assert.equal(result, 5);
  assert.deepEqual(seen, [42, 17, 42, 9, 5]);
});

test('gives the event loop a turn before the first batch', async () => {
  const seen = [];
  const heartbeat = new Promise(resolveHeartbeat => {
    setImmediate(() => {
      seen.push('heartbeat');
      resolveHeartbeat();
    });
  });
  const pending = processTicketUpdates([1, 2], (id) => { seen.push(id); });
  assert.deepEqual(seen, []);
  await Promise.all([pending, heartbeat]);
  assert.deepEqual(seen, ['heartbeat', 1, 2]);
});

test('an immediate scheduled during a batch can run before a later batch', async () => {
  const seen = [];
  let heartbeat;
  const heartbeatDone = new Promise((resolveHeartbeat) => { heartbeat = resolveHeartbeat; });
  await processTicketUpdates([1, 2, 3, 4], (id) => {
    seen.push(`ticket:${id}`);
    if (id === 2) {
      setImmediate(() => { seen.push('heartbeat'); heartbeat(); });
    }
  }, 2);
  await heartbeatDone;
  assert.deepEqual(seen, ['ticket:1', 'ticket:2', 'heartbeat', 'ticket:3', 'ticket:4']);
});

test('supports a batch size of one with asynchronous handlers', async () => {
  const seen = [];
  assert.equal(await processTicketUpdates([3, 1], async (id) => {
    await Promise.resolve();
    seen.push(id);
  }, 1), 2);
  assert.deepEqual(seen, [3, 1]);
});

test('empty input finishes without calling the handler', async () => {
  assert.equal(await processTicketUpdates([], () => { throw new Error('should not run'); }), 0);
});

test('rejects invalid arguments before processing', async () => {
  await assert.rejects(processTicketUpdates('42', () => {}), TypeError);
  await assert.rejects(processTicketUpdates([42], null), TypeError);
  for (const size of [0, -1, 1.2, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(processTicketUpdates([42], () => {}, size), RangeError);
  }
});

test('propagates handler failure and stops subsequent tickets', async () => {
  const seen = [];
  await assert.rejects(processTicketUpdates([4, 5, 6], (id) => {
    seen.push(id);
    if (id === 5) throw new Error('ticket write failed');
  }), /ticket write failed/);
  assert.deepEqual(seen, [4, 5]);
});
