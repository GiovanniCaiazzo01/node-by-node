import { randomUUID } from 'node:crypto';
import { Queue, UnrecoverableError, Worker } from 'bullmq';
import {
  createNoticeProcessor, PermanentNoticeError, readNotice,
} from '../chapters/61-retries-idempotency-and-dead-letters/notice.mjs';

const queueName = 'support-desk-notices';
const jobName = 'ticket-status-email';

function redisAddress(restore, compose) {
  if (compose) return { host: 'redis', port: 6379 };
  return { host: '127.0.0.1', port: restore ? 16387 : 16386 };
}

export function openQueue({ restore = false, compose = false } = {}) {
  const queue = new Queue(queueName, { connection: {
    ...redisAddress(restore, compose), maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 1500,
    commandTimeout: 2000, retryStrategy: null,
  } });
  queue.on('error', error => console.error('Queue unavailable:', error.code ?? error.name));
  return queue;
}

export async function publishNext(pool, queue, { leaseMs = 10000 } = {}) {
  const claim = randomUUID();
  const result = await pool.query(
    `WITH next_event AS (
       SELECT event_id FROM support_desk.outbox
       WHERE published_at IS NULL AND attempts < 6 AND next_attempt_at <= now()
         AND (claim_until IS NULL OR claim_until <= now())
       ORDER BY next_attempt_at, event_id LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     UPDATE support_desk.outbox AS o SET
       claim_token = $1, claim_until = now() + $2::integer * interval '1 millisecond', attempts = attempts + 1
     FROM next_event WHERE o.event_id = next_event.event_id
     RETURNING o.event_id AS "eventId", owner_id AS "ownerId", ticket_id AS "ticketId", status, attempts`,
    [claim, leaseMs]);
  if (result.rowCount === 0) return false;
  const { attempts, ...notice } = result.rows[0];

  try {
    readNotice({ name: jobName, data: notice });
    await queue.add(jobName, notice, {
      jobId: notice.eventId, attempts: 3, backoff: { type: 'exponential', delay: 500 },
      removeOnComplete: false, removeOnFail: false,
    });
  } catch (error) {
    await pool.query(
      `UPDATE support_desk.outbox
       SET claim_token = NULL, claim_until = NULL, next_attempt_at = now() + $2::integer * interval '1 millisecond'
       WHERE event_id = $1 AND claim_token = $3`,
      [notice.eventId, 500 * 2 ** (attempts - 1), claim]);
    throw error;
  }

  const published = await pool.query(
    `UPDATE support_desk.outbox SET published_at = now(), claim_token = NULL, claim_until = NULL
     WHERE event_id = $1 AND claim_token = $2`, [notice.eventId, claim]);
  return published.rowCount === 1;
}

export function createSender(pool) {
  return async ({ ownerId, ticketId, status }, { idempotencyKey }) => {
    const receipt = await pool.query(
      `INSERT INTO support_desk.delivery_receipts AS r (event_id, owner_id, ticket_id, status)
       SELECT event_id, owner_id, ticket_id, status FROM support_desk.outbox
       WHERE event_id = $1 AND owner_id = $2 AND ticket_id = $3 AND status = $4
       ON CONFLICT (event_id) DO UPDATE SET attempts = r.attempts + 1 RETURNING event_id`,
      [idempotencyKey, ownerId, ticketId, status]);
    if (!receipt.rowCount) throw new PermanentNoticeError('job does not match committed intent');
  };
}

export function openWorker(send, { restore = false, compose = false, ...options } = {}) {
  const processNotice = createNoticeProcessor(send);
  const worker = new Worker(queueName, async job => {
    try {
      return await processNotice(job);
    } catch (error) {
      if (error instanceof PermanentNoticeError) throw new UnrecoverableError(error.message);
      throw error;
    }
  }, { connection: { ...redisAddress(restore, compose), maxRetriesPerRequest: null }, ...options });
  worker.on('error', error => console.error('Worker connection failed:', error.code ?? error.name));
  return worker;
}
