import { relayPending } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createNoticeProcessor } from '../61-retries-idempotency-and-dead-letters/notice.mjs';

export function createRecoveryCycle({ db, queue, send }) {
  if (!db || !queue || typeof send !== 'function') throw new TypeError('db, queue and send required');
  const processNotice = createNoticeProcessor(send);
  return async function runCycle({ afterEnqueue = () => {}, afterEffect = () => {} } = {}) {
    // Let relay errors propagate. Unpublished intent must remain available to retry.
    await relayPending(db, (name, data, options) => queue.add(name, data, options), {
      afterAdd: afterEnqueue
    });
    const job = queue.first();
    if (!job) return { handled: false };
    await processNotice(job);
    // A worker can die here. Do not acknowledge work before this boundary.
    await afterEffect(job);
    queue.ack(job.id);
    return { handled: true, eventId: job.id };
  };
}
