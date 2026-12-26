import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createMemoryDatabase, relayPending } from './outbox.mjs';
import { createWriter } from './solution.mjs';

const change = { ownerId: 7, ticketId: 12, status: 'resolved' };

test('one successful change commits ticket and one intent together', () => {
  const db = createMemoryDatabase();
  const id = createWriter(db)(change);
  assert.equal(id, 'evt-00000001');
  assert.equal(db.readTicket(12).status, 'resolved');
  assert.deepEqual(db.pending().map(row => row.eventId), [id]);
});

test('failed intent insert rolls the ticket change back', () => {
  const db = createMemoryDatabase({ failOnIntent: true });
  assert.throws(() => createWriter(db)(change), /outbox insert failed/);
  assert.equal(db.readTicket(12).status, 'open');
  assert.equal(db.pending().length, 0);
});

test('wrong owner and invalid status cannot create an intent', () => {
  const db = createMemoryDatabase();
  assert.throws(() => createWriter(db)({ ...change, ownerId: 8 }), /not owned/);
  assert.throws(() => createWriter(db)({ ...change, status: 'secret' }), /unknown ticket status/);
  assert.equal(db.readTicket(12).status, 'open');
  assert.equal(db.allIntents().length, 0);
});

test('failed queue add keeps the outbox event pending', async () => {
  const db = createMemoryDatabase();
  createWriter(db)(change);
  await assert.rejects(relayPending(db, async () => { throw new Error('Redis unavailable'); }), /Redis unavailable/);
  assert.equal(db.pending().length, 1);
});

test('post-enqueue crash yields a repeat with the same event ID', async () => {
  const db = createMemoryDatabase();
  const eventId = createWriter(db)(change);
  const calls = [];
  const add = async (name, data, options) => calls.push({ name, data, options });
  await assert.rejects(relayPending(db, add, { afterAdd: () => { throw new Error('crash'); } }), /crash/);
  assert.equal(db.pending().length, 1);
  await relayPending(db, add);
  assert.equal(db.pending().length, 0);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(({ options }) => options.jobId), [eventId, eventId]);
  assert.deepEqual(Object.keys(calls[0].data).sort(), ['eventId', 'ownerId', 'status', 'ticketId']);
});

test('the model deliberately refuses asynchronous transaction callbacks', () => {
  const db = createMemoryDatabase();
  assert.throws(() => db.transaction(async tx => tx.updateTicket(change)), /async transaction unsupported/);
  assert.equal(db.readTicket(12).status, 'open');
});

// A real child process catches an unhandled rejection as a fatal exit.
// Checking the child avoids installing global process listeners in node:test.
test('rejecting an async transaction callback does not crash Node later', () => {
  const child = spawnSync(process.execPath, [
    '--unhandled-rejections=strict', 'async-boundary.mjs'
  ], { cwd: import.meta.dirname, encoding: 'utf8', timeout: 3000 });
  assert.equal(child.error, undefined, child.error?.message);
  assert.equal(child.status, 0, `exit ${child.status}: ${child.stderr}`);
  assert.match(child.stdout, /rejected callback: async transaction unsupported in teaching model/);
  assert.match(child.stdout, /unchanged ticket: open, pending: 0/);
  assert.equal(child.stderr, '');
});
