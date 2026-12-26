import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPubSub } from './memory-pubsub.mjs';

test('no listener means no stored message or late replay', async () => {
  const bus = createMemoryPubSub();
  assert.equal(bus.publish('updates', 'missed'), 0);
  const received = [];
  bus.subscribe('updates', (value) => received.push(value));
  assert.deepEqual(await bus.deliver(), { processed: 0, failed: 0, dropped: 0 });
  assert.deepEqual(received, []);
});

test('fan-out targets current listeners but not other topics', async () => {
  const bus = createMemoryPubSub();
  const a = [], b = [];
  bus.subscribe('updates', (value) => a.push(value));
  bus.subscribe('updates', (value) => b.push(value));
  bus.subscribe('different', () => assert.fail('wrong topic'));
  assert.equal(bus.publish('updates', 'hello'), 2);
  assert.deepEqual(await bus.deliver(), { processed: 2, failed: 0, dropped: 0 });
  assert.deepEqual([a, b], [['hello'], ['hello']]);
});

test('a disconnect before local dispatch drops an already matched message', async () => {
  const bus = createMemoryPubSub();
  const received = [];
  const stop = bus.subscribe('updates', (value) => received.push(value));
  assert.equal(bus.publish('updates', 'old'), 1);
  stop();
  assert.deepEqual(await bus.deliver(), { processed: 0, failed: 0, dropped: 1 });
  bus.subscribe('updates', (value) => received.push(value));
  await bus.deliver();
  assert.deepEqual(received, []);
});

test('a listener failure does not turn a publish count into a job acknowledgement', async () => {
  const bus = createMemoryPubSub();
  bus.subscribe('updates', async () => { throw new Error('failed to send email'); });
  assert.equal(bus.publish('updates', 'ticket-12'), 1);
  assert.deepEqual(await bus.deliver(), { processed: 0, failed: 1, dropped: 0 });
  assert.equal(bus.pendingCount(), 0);
  assert.deepEqual(await bus.deliver(), { processed: 0, failed: 0, dropped: 0 });
});

test('the teaching buffer has a bounded capacity and rejects before partial fan-out', async () => {
  const bus = createMemoryPubSub({ maxPending: 1 });
  bus.subscribe('updates', () => {});
  bus.subscribe('updates', () => {});
  assert.throws(() => bus.publish('updates', 'x'), /buffer is full/);
  assert.equal(bus.pendingCount(), 0);
  assert.throws(() => createMemoryPubSub({ maxPending: 0 }), /positive integer/);
  assert.deepEqual(await bus.deliver(), { processed: 0, failed: 0, dropped: 0 });
});
