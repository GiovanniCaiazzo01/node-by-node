import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Queue, Worker, UnrecoverableError } from 'bullmq';
import { assertLocalRedis } from '../60-bullmq-and-durable-job-queues/guard.mjs';
import { createNoticeProcessor, PermanentNoticeError } from './notice.mjs';

// Only use Chapter 56's disposable, loopback Redis. Never reuse a shared queue.
const connection = {
  ...assertLocalRedis(),
  connectTimeout: 2_000,
  // This one-shot demo exits if its local Redis connection cannot recover.
  retryStrategy: attempt => attempt === 1 ? 100 : null,
};
const queueName = `desk-ch61-${randomUUID().replaceAll('-', '')}`;
const queue = new Queue(queueName, {
  connection: { ...connection, maxRetriesPerRequest: 1, commandTimeout: 2_000 },
});
let worker;
let connectionError;
queue.on('error', error => { connectionError = error; });

const event = (eventId, status = 'resolved') => ({
  eventId, ownerId: 7, ticketId: 12, status,
});
const options = eventId => ({
  jobId: eventId,
  attempts: 3,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnComplete: false,
  removeOnFail: false,
});

// This Set represents a fake sender's receipt ledger for ONE process only.
// A real gateway must provide durable idempotency; this is not an email send.
const effects = new Set();
const attempts = new Map();
const processNotice = createNoticeProcessor(async (_change, { idempotencyKey }) => {
  const count = (attempts.get(idempotencyKey) ?? 0) + 1;
  attempts.set(idempotencyKey, count);
  effects.add(idempotencyKey);
  if (idempotencyKey === 'evt-00000001' && count === 1) {
    // The fake sender acted, but its acknowledgement was lost.
    throw new Error('simulated sender acknowledgement lost');
  }
});
const processJob = async job => {
  try {
    return await processNotice(job);
  } catch (error) {
    if (error instanceof PermanentNoticeError) {
      throw new UnrecoverableError('invalid stored notice');
    }
    throw error;
  }
};

async function waitForSettled(jobs, deadlineMs = 15_000) {
  const end = Date.now() + deadlineMs;
  while (Date.now() < end) {
    if (connectionError) throw new Error(`Redis connection failed: ${connectionError.message}`);
    const states = await Promise.all(jobs.map(job => job.getState()));
    if (states.every(state => state === 'completed' || state === 'failed')) return states;
    await sleep(100);
  }
  throw new Error('jobs did not settle before the 15-second deadline');
}

let queueReady = false;
try {
  await queue.waitUntilReady();
  queueReady = true;
  const retry = await queue.add('ticket-status-email', event('evt-00000001', 'in_progress'), options('evt-00000001'));
  const poison = await queue.add('ticket-status-email', { ...event('evt-00000002'), unexpectedField: true }, options('evt-00000002'));
  const nextEvent = await queue.add('ticket-status-email', event('evt-00000003'), options('evt-00000003'));

  worker = new Worker(queueName, processJob, {
    connection: { ...connection, maxRetriesPerRequest: null },
    concurrency: 1,
  });
  worker.on('error', error => { connectionError = error; });
  await worker.waitUntilReady();

  const states = await waitForSettled([retry, poison, nextEvent]);
  assert.deepEqual(states, ['completed', 'failed', 'completed']);
  assert.equal((await queue.getJob(retry.id)).attemptsMade, 2);
  assert.equal((await queue.getJob(poison.id)).attemptsMade, 1);
  assert.equal((await queue.getJob(nextEvent.id)).attemptsMade, 1);
  assert.equal(attempts.get('evt-00000001'), 2);
  assert.equal(attempts.has('evt-00000002'), false, 'invalid payload must never reach sender');
  assert.equal(effects.size, 2, 'only two distinct event effects');

  // A duplicate jobId is suppressed while that completed job is retained.
  // This does not provide durable sender idempotency after job removal.
  const duplicate = await queue.add('ticket-status-email', event('evt-00000001', 'in_progress'), options('evt-00000001'));
  assert.equal(duplicate.id, retry.id);
  assert.equal(await duplicate.getState(), 'completed');
  assert.equal(effects.size, 2);

  console.log('retry: completed after 2 attempts; one simulated effect');
  console.log('poison: failed after 1 attempt; sender not called');
  console.log('distinct event: completed; 2 simulated effects total');
  console.log('duplicate enqueue: retained job ID; no new attempt');
} catch (error) {
  console.error(queueReady
    ? `FAIL: ${error.message}`
    : `FAIL: Redis at 127.0.0.1:16379 is unavailable. Start the Chapter 56 Redis fixture and rerun npm run demo:live. (${error.message})`);
  process.exitCode = 1;
} finally {
  // Only the randomly named queue above may be removed. Never flush Redis.
  try { if (worker) await worker.close(); }
  catch (error) { console.error(`Worker close failed: ${error.message}`); process.exitCode = 1; }
  if (queueReady) {
    try { await queue.obliterate({ force: true }); console.log('removed isolated demo queue'); }
    catch (error) { console.error(`Queue cleanup failed: ${error.message}`); process.exitCode = 1; }
  }
  try { await queue.close(); }
  catch (error) { console.error(`Queue close failed: ${error.message}`); process.exitCode = 1; }
}
