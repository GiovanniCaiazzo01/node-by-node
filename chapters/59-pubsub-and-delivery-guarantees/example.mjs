import { createMemoryPubSub } from './memory-pubsub.mjs';

const bus = createMemoryPubSub();
const topic = 'desk:ch59:ticket-status';
console.log(`without listeners: ${bus.publish(topic, { ticketId: 12, status: 'resolved' })}`);

const received = [];
const disconnect = bus.subscribe(topic, ({ status }) => received.push(status));
console.log(`with one listener: ${bus.publish(topic, { ticketId: 12, status: 'resolved' })}`);
console.log(`processed: ${(await bus.deliver()).processed} (${received.join(', ')})`);

disconnect();
console.log(`while offline: ${bus.publish(topic, { ticketId: 13, status: 'open' })}`);
bus.subscribe(topic, ({ status }) => received.push(status));
console.log(`after reconnect, without new publish: ${(await bus.deliver()).processed}`);

bus.subscribe(topic, () => { throw new Error('consumer crashed'); });
console.log(`matched listeners before failure: ${bus.publish(topic, { ticketId: 14, status: 'resolved' })}`);
console.log(`failed handlers: ${(await bus.deliver()).failed}`);
