import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';

const target = process.env.IPC_CHECK_TARGET ?? './ipc-runner.mjs';
const { requestTicket } = await import(new URL(target, import.meta.url));

class FakeChild extends EventEmitter {
  sent;
  sendCallback;
  kills = 0;
  send(message, callback) {
    this.sent = message;
    this.sendCallback = callback;
    return true;
  }
  kill() { this.kills++; return true; }
  close(code = 0, signal = null) { this.emit('close', code, signal); }
  reply(patch = {}) {
    this.emit('message', {
      kind: 'ticket.result', requestId: this.sent.requestId,
      ticketId: this.sent.ticketId, summary: 'Ticket T-42 ready', ...patch,
    });
  }
}

function runFake(ticketId = 'T-42') {
  const child = new FakeChild();
  const result = requestTicket(ticketId, {
    forkChild: (script, args, options) => {
      assert.match(script, /ipc-child\.mjs$/);
      assert.deepEqual(args, []);
      assert.deepEqual(options.execArgv, []);
      assert.deepEqual(options.stdio, ['ignore', 'ignore', 'ignore', 'ipc']);
      assert.equal(options.serialization, 'json');
      return child;
    },
    timeoutMs: 500,
  });
  return { child, result };
}

function assertClean(child) {
  for (const name of ['message', 'error', 'disconnect', 'close']) {
    assert.equal(child.listenerCount(name), 0, `${name} listeners remain`);
  }
}

test('forked Node.js process replies to a real request', async () => {
  assert.equal(await requestTicket('T-42'), 'Ticket T-42 ready');
});

test('application error reply is not a successful result', async () => {
  await assert.rejects(requestTicket('missing'), /ticket request failed: ticket not found/);
});

test('request ID is fresh and fork options do not inherit execArgv', async () => {
  const a = runFake();
  const b = runFake();
  assert.equal(a.child.sent.kind, 'ticket.request');
  assert.match(a.child.sent.requestId, /^[0-9a-f-]{36}$/);
  assert.notEqual(a.child.sent.requestId, b.child.sent.requestId);
  a.child.sendCallback(null);
  b.child.sendCallback(null);
  a.child.reply();
  b.child.reply();
  a.child.close();
  b.child.close();
  assert.equal(await a.result, 'Ticket T-42 ready');
  assert.equal(await b.result, 'Ticket T-42 ready');
  assertClean(a.child);
});

test('invalid arguments throw before forking', () => {
  const failFork = () => { throw new Error('unexpected fork'); };
  for (const ticketId of ['', '../secret', 'a b', '$(id)', 42, 'x'.repeat(33)]) {
    assert.throws(() => requestTicket(ticketId, { forkChild: failFork }), TypeError);
  }
  for (const timeoutMs of [0, -1, 3.2, '100', 10_001]) {
    assert.throws(() => requestTicket('T-42', { forkChild: failFork, timeoutMs }), RangeError);
  }
  assert.throws(() => requestTicket('T-42', { forkChild: 4 }), TypeError);
});

test('fork factory throw becomes a rejection', async () => {
  await assert.rejects(requestTicket('T-42', {
    forkChild: () => { throw new Error('fork failed'); },
  }), /fork failed/);
});

test('a reply arriving after exit is still accepted before close', async () => {
  const { child, result } = runFake();
  child.emit('exit', 0, null);
  child.sendCallback(null);
  child.reply();
  child.emit('disconnect');
  child.close();
  assert.equal(await result, 'Ticket T-42 ready');
  assertClean(child);
});

test('a mismatched request ID is rejected and requests termination', async () => {
  const { child, result } = runFake();
  child.reply({ requestId: 'other' });
  child.close();
  await assert.rejects(result, /identity mismatch/);
  assert.equal(child.kills, 1);
  assertClean(child);
});

test('a mismatched ticket ID is rejected', async () => {
  const { child, result } = runFake();
  child.reply({ ticketId: 'other' });
  child.close();
  await assert.rejects(result, /identity mismatch/);
});

test('malformed and oversized replies are rejected', async () => {
  for (const patch of [{ kind: 'something.else' }, { summary: 'x'.repeat(257) }, { summary: 4 }]) {
    const { child, result } = runFake();
    child.reply(patch);
    child.close();
    await assert.rejects(result, /invalid IPC reply/);
    assert.equal(child.kills, 1);
  }
});

test('duplicate replies are rejected', async () => {
  const { child, result } = runFake();
  child.reply();
  child.reply();
  child.close();
  await assert.rejects(result, /duplicate IPC reply/);
  assert.equal(child.kills, 1);
});

test('disconnect without a reply cannot succeed', async () => {
  const { child, result } = runFake();
  child.emit('disconnect');
  child.close();
  await assert.rejects(result, /disconnected before reply/);
  assertClean(child);
});

test('a reply after disconnect cannot turn failure into success', async () => {
  const { child, result } = runFake();
  child.emit('disconnect');
  child.reply();
  child.close();
  await assert.rejects(result);
  assertClean(child);
});

test('exit before reply cannot succeed', async () => {
  const { child, result } = runFake();
  child.emit('exit', 0, null);
  child.close();
  await assert.rejects(result, /closed before reply/);
});

test('nonzero exit and signal termination reject even with a valid message', async () => {
  const a = runFake();
  a.child.reply();
  a.child.close(3);
  await assert.rejects(a.result, /code 3/);
  const b = runFake();
  b.child.reply();
  b.child.close(null, 'SIGTERM');
  await assert.rejects(b.result, /terminated by SIGTERM/);
});

test('send callback error rejects; it is not job acknowledgement', async () => {
  const { child, result } = runFake();
  child.sendCallback(new Error('send failed'));
  child.close();
  await assert.rejects(result, /send failed/);
  assert.equal(child.kills, 1);
});

test('synchronous send error and asynchronous child error reject', async () => {
  const child1 = new FakeChild();
  child1.send = () => { throw new Error('cannot send'); };
  const p1 = requestTicket('T-42', { forkChild: () => child1 });
  child1.close();
  await assert.rejects(p1, /cannot send/);
  assertClean(child1);
  const { child, result } = runFake();
  child.emit('error', new Error('spawn problem'));
  child.close();
  await assert.rejects(result, /spawn problem/);
  assertClean(child);
});

test('an undefined send failure survives a later reply and clean exit', async () => {
  const child = new FakeChild();
  child.send = (message) => {
    child.sent = message;
    throw undefined;
  };
  const result = requestTicket('T-42', { forkChild: () => child });
  child.reply();
  child.close();
  await assert.rejects(result, reason => reason === undefined);
  assert.equal(child.kills, 1);
  assertClean(child);
});

test('send false can mean backpressure; the callback and reply still matter', async () => {
  const child = new FakeChild();
  child.send = (message, callback) => {
    child.sent = message;
    child.sendCallback = callback;
    return false;
  };
  const result = requestTicket('T-42', { forkChild: () => child });
  child.sendCallback(null);
  child.reply();
  child.close();
  assert.equal(await result, 'Ticket T-42 ready');
});

test('hung IPC request is terminated after its timeout', async () => {
  await assert.rejects(requestTicket('hang', { timeoutMs: 250 }), /timed out/);
});
