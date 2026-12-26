import { EventEmitter } from 'node:events';
import { memoryUsage } from 'node:process';
import { createTicketTimeline } from './solution.js';

const bus = new EventEmitter();
const timeline = createTicketTimeline(bus, { maxEntries: 2, maxBytes: 12 });
for (const id of ['T-1', 'T-2', 'T-3']) {
  bus.emit('ticket:updated', { id, status: 'open', note: 'hello' });
}
console.log(`Retained tickets: ${timeline.snapshot().map((ticket) => ticket.id).join(', ')}`);
console.log(`Retained note bytes: ${timeline.stats().noteBytes}`);

const sample = memoryUsage();
console.log(`Memory fields available: ${['rss', 'heapUsed', 'arrayBuffers'].every((key) => Number.isInteger(sample[key]))}`);
// These measurements fluctuate; do not compare them to fixed expected numbers.
console.log(`Current RSS bytes (one sample): ${sample.rss}`);
timeline.stop();
console.log(`Listeners after stop: ${bus.listenerCount('ticket:updated')}`);
