import { createNoticeProcessor } from '../61-retries-idempotency-and-dead-letters/notice.mjs';

// The worker has no queue or sender state. It asks its parent to perform the
// sender effect over IPC. This is NOT a BullMQ worker or a durable sender.
if (!process.send) throw new Error('This example must be forked with IPC');
let busy = false;
let requestId = 0;
const pending = new Map();
const processNotice = createNoticeProcessor((change, { idempotencyKey }) => new Promise((resolve, reject) => {
  const id = ++requestId;
  pending.set(id, { resolve, reject });
  process.send({ type: 'send', id, change, idempotencyKey }, (error) => {
    if (error && pending.delete(id)) reject(error);
  });
}));

process.on('message', (message) => {
  if (message?.type === 'send-result') {
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.ok === true) waiter.resolve();
    else waiter.reject(new Error('sender unavailable'));
    return;
  }
  if (message?.type !== 'work' || busy) return;
  busy = true;
  (async () => {
    try {
      await processNotice(message.job);
      // The parent has already recorded the effect and confirmed it to us.
      // Exit the *real OS process*, before any acknowledgement can be sent.
      if (message.crashAfterEffect === true) process.exit(77);
      process.send({ type: 'complete', eventId: message.job.id }, () => process.disconnect());
    } catch (error) {
      process.send({ type: 'failed', detail: error.message }, () => process.disconnect());
    }
  })();
});
