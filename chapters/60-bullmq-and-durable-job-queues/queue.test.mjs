import test from 'node:test';
import assert from 'node:assert/strict';
import { createTicketJob, statusPayload } from './producer.mjs';
import { createStatusProcessor } from './processor.mjs';

const safeChange = { ownerId: 7, ticketId: 12, status: 'resolved' };

test('only necessary fields reach a queue, with an explicit retry policy', async () => {
  const calls = [];
  const enqueue = createTicketJob({ add: async (...args) => { calls.push(args); return { id: '1' }; } });
  assert.deepEqual(await enqueue({ ...safeChange, internalNote: 'private' }), { id: '1' });
  assert.deepEqual(calls[0][1], safeChange);
  assert.deepEqual(calls[0][2], { attempts: 3, backoff: { type: 'fixed', delay: 2000 }, removeOnComplete: false, removeOnFail: false });
});

test('invalid changes cannot be queued', async () => {
  let count = 0;
  const enqueue = createTicketJob({ add: async () => { count++; } });
  for (const change of [undefined, { ...safeChange, ownerId: 0 }, { ...safeChange, ticketId: NaN }, { ...safeChange, status: 'closed' }]) {
    await assert.rejects(() => enqueue(change), TypeError);
  }
  assert.equal(count, 0);
});

test('enqueue failures propagate instead of pretending to be success', async () => {
  const enqueue = createTicketJob({ add: async () => { throw new Error('Redis offline'); } });
  await assert.rejects(() => enqueue(safeChange), /Redis offline/);
});

test('worker calls the injected sender with validated data', async () => {
  const received = [];
  const work = createStatusProcessor(async change => { received.push(change); });
  assert.deepEqual(await work({ name: 'ticket-status-email', data: { ...safeChange, password: 'not forwarded' } }), { acceptedBySender: true });
  assert.deepEqual(received, [safeChange]);
});

test('worker errors are not converted into successful jobs', async () => {
  const work = createStatusProcessor(async () => { throw new Error('email gateway down'); });
  await assert.rejects(() => work({ name: 'ticket-status-email', data: safeChange }), /email gateway down/);
});

test('worker rejects unsupported jobs and malformed payloads', async () => {
  const work = createStatusProcessor(async () => {});
  await assert.rejects(() => work({ name: 'delete-all', data: safeChange }), /unexpected job/);
  await assert.rejects(() => work({ name: 'ticket-status-email', data: { ...safeChange, ticketId: -1 } }), /positive safe/);
  assert.deepEqual(statusPayload(safeChange), safeChange);
});
