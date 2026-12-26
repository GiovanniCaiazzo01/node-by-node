import { createTicketJob } from './producer.mjs';
import { createStatusProcessor } from './processor.mjs';

// A tiny queue spy demonstrates the producer/worker boundary, NOT Redis durability.
const waiting = [];
const queue = { async add(name, data, options) {
  waiting.push({ name, data, options });
  return { id: String(waiting.length) };
} };
const enqueue = createTicketJob(queue);
await enqueue({ ownerId: 7, ticketId: 12, status: 'resolved', internalNote: 'never enqueue me' });
console.log(`queued without a worker: ${waiting.length}`);
const processJob = createStatusProcessor(async ({ ticketId }) => {
  console.log(`simulated email requested for ticket ${ticketId}`);
});
await processJob(waiting.shift());
console.log(`waiting after simulated work: ${waiting.length}`);
