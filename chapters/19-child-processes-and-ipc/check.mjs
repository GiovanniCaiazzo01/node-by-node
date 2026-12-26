import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';

const target = process.env.CHECK_TARGET ?? './runner.mjs';
const { runReport } = await import(new URL(target, import.meta.url));

class FakeChild extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed = 0;
  kill() { this.killed++; return true; }
}

test('a real child writes a ticket report', async () => {
  assert.equal(await runReport('T-42'), 'Ticket T-42 exported\n');
});

test('safe literal argument does not become a shell command', async () => {
  let invoked = 0;
  const result = await runReport('ticket_7', {
    spawnChild(executable, args, options) {
      invoked++;
      assert.equal(executable, process.execPath);
      assert.equal(args.length, 2);
      assert.match(args[0], /report-child\.mjs$/);
      assert.equal(args[1], 'ticket_7');
      assert.equal(options.shell, false);
      assert.deepEqual(options.stdio, ['ignore', 'pipe', 'pipe']);
      assert.equal(options.timeout, 2000);
      return spawn(executable, args, options);
    },
  });
  assert.equal(invoked, 1);
  assert.equal(result, 'Ticket ticket_7 exported\n');
});

test('nonzero exit reports stderr and does not pretend success', async () => {
  await assert.rejects(runReport('fail'), /ticket unavailable/);
});

test('output byte cap rejects before collecting unbounded data', async () => {
  await assert.rejects(runReport('large', { maxOutputBytes: 40 }));
});

test('stdout and stderr share one byte budget', async () => {
  const child = new FakeChild();
  const result = runReport('T-1', { spawnChild: () => child, maxOutputBytes: 8 });
  void result.catch(() => {});
  child.stdout.write(Buffer.from('café'));
  child.stderr.write(Buffer.from('warn'));
  const killsBeforeClose = child.killed;
  child.emit('close', 0, null);
  await assert.rejects(result);
  assert.equal(killsBeforeClose, 1, 'combined output must request termination');
});

test('output overflow still rejects after close if requesting termination throws', async () => {
  const child = new FakeChild();
  const killError = new Error('could not request termination');
  const lateError = new Error('later child error');
  child.kill = () => {
    child.killed++;
    throw killError;
  };
  const result = runReport('T-1', { spawnChild: () => child, maxOutputBytes: 4 });
  void result.catch(() => {});
  try {
    assert.doesNotThrow(() => child.stdout.write(Buffer.from('too long')));
    child.emit('error', lateError);
  } finally {
    child.emit('close', 0, null);
  }
  await assert.rejects(result, error => error !== killError && error !== lateError);
  assert.equal(child.killed, 1);
  assert.equal(child.listenerCount('error'), 0);
});

test('input validation happens before creating processes', () => {
  const failIfSpawned = () => { throw new Error('spawned unexpectedly'); };
  for (const id of ['', '../secret', 'a b', '$(id)', 42, 'a'.repeat(33)]) {
    assert.throws(() => runReport(id, { spawnChild: failIfSpawned }), TypeError);
  }
});

test('invalid options are rejected before spawn', () => {
  const noSpawn = () => { throw new Error('should not spawn'); };
  for (const size of [0, -1, 1.5, 100_000, '1024']) {
    assert.throws(() => runReport('T-1', { spawnChild: noSpawn, maxOutputBytes: size }), RangeError);
  }
  assert.throws(() => runReport('T-1', { spawnChild: 17 }), TypeError);
});

test('synchronous factory errors reject the report', async () => {
  await assert.rejects(runReport('T-1', { spawnChild: () => { throw new Error('factory broke'); } }));
});

test('asynchronous spawn errors propagate', async () => {
  await assert.rejects(runReport('T-1', {
    spawnChild: (_, args, options) => spawn('/nonexistent-node-by-node-executable-98765', args, options),
  }), { code: 'ENOENT' });
});

test('wait for close after exit and decode split UTF-8 bytes together', async () => {
  const child = new FakeChild();
  const result = runReport('T-1', { spawnChild: () => child });
  const payload = Buffer.from('Ticket café exported\n');
  child.emit('exit', 0, null);
  child.stdout.write(payload.subarray(0, 10));
  child.stdout.write(payload.subarray(10, 12));
  child.stdout.write(payload.subarray(12));
  child.stdout.end();
  child.stderr.end();
  child.emit('close', 0, null);
  assert.equal(await result, 'Ticket café exported\n');
  assert.equal(child.listenerCount('error'), 0);
  assert.equal(child.stdout.listenerCount('data'), 0);
});

test('stdout and stderr stream errors reject without crashing or leaking listeners', async () => {
  for (const streamName of ['stdout', 'stderr']) {
    const child = new FakeChild();
    const pending = runReport('T-1', { spawnChild: () => child });
    let settled = false;
    void pending.then(() => { settled = true; }, () => { settled = true; });
    child[streamName].destroy(new Error(`${streamName} pipe failed`));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false, 'stream failures must wait for the child to close');
    child.emit('close', 0, null);
    await assert.rejects(pending);
    assert.equal(child.killed, 1);
    assert.equal(child.stdout.listenerCount('error'), 0);
    assert.equal(child.stderr.listenerCount('error'), 0);
    assert.equal(child.listenerCount('error'), 0);
  }
});

test('slow child is terminated by the configured spawn timeout', async () => {
  await assert.rejects(runReport('hang'));
});
