import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDatabase, relayPending } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createWriter } from '../62-the-dual-write-problem-and-outbox/solution.mjs';
import { createQueueFixture, createSenderFixture } from './fixture.mjs';
import { runWorkerOnce, runProcessCrashDemo } from './process-crash.mjs';

async function setup() {
  const db = createMemoryDatabase();
  const eventId = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'resolved' });
  const queue = createQueueFixture();
  const sender = createSenderFixture();
  await relayPending(db, (name, data, options) => queue.add(name, data, options));
  return { db, queue, sender, eventId };
}

test('real child process exits after sender effect and replacement resumes without a duplicate', async () => {
  const r = await runProcessCrashDemo();
  assert.deepEqual(r.afterCrash.pending, [r.eventId]);
  assert.equal(r.afterCrash.deliveries, 1);
  assert.equal(r.afterRecovery.deliveries, 1);
  assert.equal(r.afterRecovery.attempts, 2);
  assert.deepEqual(r.afterRecovery.pending, []);
});

test('normal child completion acknowledges only after the sender effect', async () => {
  const { queue, sender, eventId } = await setup();
  const result = await runWorkerOnce(queue, sender);
  assert.equal(result.exitCode, 0);
  assert.equal(result.acknowledged, true);
  assert.deepEqual(sender.deliveries().map(row => row.eventId), [eventId]);
  assert.deepEqual(queue.pending(), []);
});

test('sender failure does not acknowledge; replacement can try again', async () => {
  const { queue, sender, eventId } = await setup();
  sender.setAvailable(false);
  const failed = await runWorkerOnce(queue, sender);
  assert.equal(failed.acknowledged, false);
  assert.equal(failed.failure, 'sender unavailable');
  assert.deepEqual(queue.pending(), [eventId]);
  assert.equal(sender.deliveries().length, 0);
  sender.setAvailable(true);
  const next = await runWorkerOnce(queue, sender);
  assert.equal(next.acknowledged, true);
  assert.equal(sender.deliveries().length, 1);
});

test('invalid notice is rejected inside child before any sender attempt', async () => {
  const sender = createSenderFixture();
  const queue = { first: () => ({ id: 'evt-00000001', name: 'ticket-status-email', data: {
    eventId: 'evt-00000001', ownerId: 7, ticketId: 12, status: 'open', session: 'private',
  } }), ack: () => { throw new Error('unexpected acknowledgement'); } };
  const result = await runWorkerOnce(queue, sender);
  assert.equal(result.acknowledged, false);
  assert.match(result.failure, /unexpected job payload fields/);
  assert.equal(sender.attempts(), 0);
});

test('missing queue job starts no child or sender effect', async () => {
  const queue = createQueueFixture();
  const sender = createSenderFixture();
  assert.deepEqual(await runWorkerOnce(queue, sender), { attempted: false });
  assert.equal(sender.attempts(), 0);
});

test('acknowledgement failure stays recoverable after a real child completes', async () => {
  const { queue, sender, eventId } = await setup();
  const ack = queue.ack.bind(queue);
  let failOnce = true;
  queue.ack = id => {
    if (failOnce) {
      failOnce = false;
      throw new Error('queue acknowledgement temporarily unavailable');
    }
    return ack(id);
  };

  const failedAck = await runWorkerOnce(queue, sender);
  assert.equal(failedAck.exitCode, 0, 'the child completed its work');
  assert.equal(failedAck.acknowledged, false);
  assert.equal(failedAck.failure, 'queue acknowledgement failed');
  assert.deepEqual(queue.pending(), [eventId]);
  assert.equal(sender.deliveries().length, 1);

  const retry = await runWorkerOnce(queue, sender);
  assert.equal(retry.acknowledged, true);
  assert.equal(retry.failure, null);
  assert.deepEqual(queue.pending(), []);
  assert.equal(sender.attempts(), 2);
  assert.equal(sender.deliveries().length, 1);
});
