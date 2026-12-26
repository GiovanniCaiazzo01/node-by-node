import { readNotice } from '../61-retries-idempotency-and-dead-letters/notice.mjs';

// A visible, single-process test double: NOT BullMQ, Redis, or persistent storage.
export function createQueueFixture() {
  const jobs = new Map();
  let available = true;
  let addAttempts = 0;
  return {
    setAvailable(value) { available = value; },
    async add(name, data, options) {
      addAttempts++;
      if (!available) throw new Error('queue unavailable');
      readNotice({ name, data });
      if (!options || options.jobId !== data.eventId) throw new Error('unstable job ID');
      if (!jobs.has(options.jobId)) {
        jobs.set(options.jobId, { id: options.jobId, name, data: { ...data } });
      }
    },
    first() {
      const job = jobs.values().next().value;
      return job && { ...job, data: { ...job.data } };
    },
    ack(id) {
      if (!jobs.delete(id)) throw new Error('unknown job acknowledgement');
    },
    pending() { return [...jobs.keys()]; },
    addAttempts() { return addAttempts; }
  };
}

// The receipt set survives new runner instances ONLY because this fixture is reused.
export function createSenderFixture() {
  const receipts = new Set();
  const deliveries = [];
  let available = true;
  let attempts = 0;
  return {
    setAvailable(value) { available = value; },
    async send(change, { idempotencyKey } = {}) {
      attempts++;
      if (!available) throw new Error('sender unavailable');
      if (typeof idempotencyKey !== 'string') throw new Error('missing idempotency key');
      if (!receipts.has(idempotencyKey)) {
        receipts.add(idempotencyKey);
        deliveries.push({ ...change, eventId: idempotencyKey });
      }
    },
    deliveries() { return deliveries.map(row => ({ ...row })); },
    attempts() { return attempts; }
  };
}
