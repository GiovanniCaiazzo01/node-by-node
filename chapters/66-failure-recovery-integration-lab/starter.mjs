import { relayPending } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createNoticeProcessor } from '../61-retries-idempotency-and-dead-letters/notice.mjs';

// Intentional bug for the lab: removing a job before its effect is confirmed.
export function createRecoveryCycle({ db, queue, send }) {
  const processNotice = createNoticeProcessor(send);
  return async function runCycle({ afterEnqueue = () => {}, afterEffect = () => {} } = {}) {
    await relayPending(db, (name, data, options) => queue.add(name, data, options), {
      afterAdd: afterEnqueue
    });
    const job = queue.first();
    if (!job) return { handled: false };
    queue.ack(job.id); // This loses work on a worker crash or sender outage.
    await processNotice(job);
    await afterEffect(job);
    return { handled: true, eventId: job.id };
  };
}
