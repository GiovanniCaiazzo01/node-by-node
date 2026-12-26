import { statusPayload } from './producer.mjs';

export function createStatusProcessor(send) {
  if (typeof send !== 'function') throw new TypeError('send function is required');
  return async function processJob(job) {
    if (!job || job.name !== 'ticket-status-email') throw new TypeError('unexpected job name');
    const change = statusPayload(job.data);
    // A rejected promise becomes a failed BullMQ attempt. Do not swallow it.
    await send(change);
    return { acceptedBySender: true };
  };
}
