import assert from 'node:assert/strict';
import { createMemoryDatabase } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createWriter } from '../62-the-dual-write-problem-and-outbox/solution.mjs';
import { createQueueFixture, createSenderFixture } from './fixture.mjs';

function setup(factory) {
  const db = createMemoryDatabase();
  const eventId = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'resolved' });
  const queue = createQueueFixture();
  const sender = createSenderFixture();
  const makeRunner = () => factory({ db, queue, send: sender.send });
  return { db, eventId, queue, sender, makeRunner };
}

export const scenarios = [
  {
    name: 'normal delivery clears the queue and keeps the ticket update',
    async run(factory) {
      const { db, queue, sender, eventId, makeRunner } = setup(factory);
      assert.deepEqual(await makeRunner()(), { handled: true, eventId });
      assert.equal(db.readTicket(12).status, 'resolved');
      assert.equal(db.pending().length, 0);
      assert.deepEqual(queue.pending(), []);
      assert.deepEqual(sender.deliveries().map(x => x.eventId), [eventId]);
    }
  },
  {
    name: 'an empty cycle reports no work and leaves the sender idle',
    async run(factory) {
      const { queue, sender, makeRunner } = setup(factory);
      await makeRunner()();
      const result = await makeRunner()({
        afterEnqueue: () => assert.fail('an empty cycle has nothing to enqueue'),
        afterEffect: () => assert.fail('an empty cycle has no sender effect'),
      });
      assert.deepEqual(result, { handled: false });
      assert.deepEqual(queue.pending(), []);
      assert.equal(sender.attempts(), 1);
    }
  },
  {
    name: 'one cycle processes at most one queued job',
    async run(factory) {
      const { db, queue, sender, eventId, makeRunner } = setup(factory);
      const second = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'open' });
      assert.deepEqual(await makeRunner()(), { handled: true, eventId });
      assert.deepEqual(queue.pending(), [second], 'the other job must remain queued');
      assert.deepEqual(sender.deliveries().map(row => row.eventId), [eventId]);
      assert.deepEqual(await makeRunner()(), { handled: true, eventId: second });
      assert.deepEqual(queue.pending(), []);
      assert.deepEqual(sender.deliveries().map(row => row.eventId), [eventId, second]);
    }
  },
  {
    name: 'queue outage does not erase committed intent',
    async run(factory) {
      const { db, queue, sender, eventId, makeRunner } = setup(factory);
      queue.setAvailable(false);
      await assert.rejects(makeRunner()(), /queue unavailable/);
      assert.equal(db.readTicket(12).status, 'resolved');
      assert.deepEqual(db.pending().map(x => x.eventId), [eventId]);
      assert.equal(sender.deliveries().length, 0);
      queue.setAvailable(true);
      await makeRunner()();
      assert.equal(sender.deliveries().length, 1);
    }
  },
  {
    name: 'relay crash after enqueue keeps the stable event ID',
    async run(factory) {
      const { db, queue, sender, eventId, makeRunner } = setup(factory);
      await assert.rejects(makeRunner()({ afterEnqueue: () => { throw new Error('relay crashed'); } }), /relay crashed/);
      assert.deepEqual(db.pending().map(x => x.eventId), [eventId]);
      assert.deepEqual(queue.pending(), [eventId]);
      await makeRunner()();
      assert.equal(queue.addAttempts(), 2);
      assert.equal(sender.deliveries().length, 1);
      assert.deepEqual(queue.pending(), []);
    }
  },
  {
    name: 'worker crash after sender effect leaves job for recovery',
    async run(factory) {
      const { queue, sender, eventId, makeRunner } = setup(factory);
      await assert.rejects(makeRunner()({ afterEffect: () => { throw new Error('worker crashed'); } }), /worker crashed/);
      assert.deepEqual(queue.pending(), [eventId], 'job must stay pending until processing is acknowledged');
      assert.deepEqual(sender.deliveries().map(x => x.eventId), [eventId]);
      await makeRunner()();
      assert.equal(sender.attempts(), 2);
      assert.equal(sender.deliveries().length, 1, 'stable idempotency key suppresses repeat in the fixture');
      assert.deepEqual(queue.pending(), []);
    }
  },
  {
    name: 'sender outage leaves the queued job eligible for retry',
    async run(factory) {
      const { queue, sender, eventId, makeRunner } = setup(factory);
      sender.setAvailable(false);
      await assert.rejects(makeRunner()(), /sender unavailable/);
      assert.deepEqual(queue.pending(), [eventId]);
      sender.setAvailable(true);
      await makeRunner()();
      assert.equal(sender.deliveries().length, 1);
    }
  },
  {
    name: 'denied ticket update creates no new event',
    async run(factory) {
      const { db, queue, sender, makeRunner } = setup(factory);
      assert.throws(() => createWriter(db)({ ownerId: 8, ticketId: 12, status: 'open' }), /not owned/);
      assert.equal(db.allIntents().length, 1);
      await makeRunner()();
      assert.equal(sender.deliveries().length, 1);
      assert.deepEqual(queue.pending(), []);
    }
  },
  {
    name: 'a second ticket transition gets a different event ID',
    async run(factory) {
      const { db, sender, makeRunner, eventId } = setup(factory);
      await makeRunner()();
      const second = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'open' });
      assert.notEqual(second, eventId);
      await makeRunner()();
      assert.deepEqual(sender.deliveries().map(x => x.eventId), [eventId, second]);
    }
  },
  {
    name: 'queue rejects private job payload before persisting it',
    async run(factory) {
      const { queue, makeRunner } = setup(factory);
      await assert.rejects(queue.add('ticket-status-email', {
        eventId: 'evt-00000099', ownerId: 7, ticketId: 12, status: 'open', session: 'secret'
      }, { jobId: 'evt-00000099' }), /unexpected job payload fields/);
      assert.deepEqual(queue.pending(), []);
      await makeRunner()();
    }
  }
];
