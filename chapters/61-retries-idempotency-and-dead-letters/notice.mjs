import { statusPayload } from '../60-bullmq-and-durable-job-queues/producer.mjs';

export class PermanentNoticeError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PermanentNoticeError';
  }
}

// The eventId must be assigned once when the business event is created.
// It is not a user-controlled ticket ID or a new random value on each retry.
export function readNotice(job) {
  if (!job || job.name !== 'ticket-status-email' ||
      !job.data || typeof job.data !== 'object' || Array.isArray(job.data)) {
    throw new PermanentNoticeError('invalid job envelope');
  }
  const keys = Object.keys(job.data).sort().join(',');
  if (keys !== 'eventId,ownerId,status,ticketId') {
    throw new PermanentNoticeError('unexpected job payload fields');
  }
  const { eventId, ownerId, ticketId, status } = job.data;
  if (typeof eventId !== 'string' || !/^evt-[a-z0-9-]{8,56}$/.test(eventId)) {
    throw new PermanentNoticeError('invalid event ID');
  }
  try {
    return { eventId, ...statusPayload({ ownerId, ticketId, status }) };
  } catch {
    throw new PermanentNoticeError('invalid ticket identity or status');
  }
}

// The sender must implement durable idempotency for this key. Merely passing
// a key does not make an external side effect happen exactly once.
export function createNoticeProcessor(send) {
  if (typeof send !== 'function') throw new TypeError('send must be a function');
  return async function processNotice(job) {
    const { eventId, ...change } = readNotice(job);
    await send(change, { idempotencyKey: eventId });
    return { acceptedBySender: true };
  };
}
