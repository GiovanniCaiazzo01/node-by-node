import { setTimeout as delay } from 'node:timers/promises';
import { mapTicketsBounded } from './solution.js';

const tickets = [42, 17, 9, 5, 21];
let inFlight = 0;
let peak = 0;

const updates = await mapTicketsBounded(tickets, async (id, { signal }) => {
  inFlight++;
  peak = Math.max(peak, inFlight);
  try {
    await delay(8, undefined, { signal });
    return `#${id}`;
  } finally {
    inFlight--;
  }
}, { concurrency: 2 });

console.log(`Updated in input order: ${updates.join(', ')}`);
console.log(`Highest in-flight count: ${peak}`);

const controller = new AbortController();
const pending = delay(100, undefined, { signal: controller.signal });
controller.abort(new Error('ticket request closed'));
try {
  await pending;
} catch (error) {
  console.log(`Canceled wait: ${error.name}`);
}
