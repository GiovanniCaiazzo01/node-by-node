import { EventEmitter } from 'node:events';
import { watchTicket } from './solution.js';

const bus = new EventEmitter();
const stop = watchTicket(bus, 42, {
  onUpdate(ticket) {
    console.log(`Ticket #${ticket.id} -> ${ticket.status}`);
  },
  onError(error) {
    console.log(`Issue: ${error.message}`);
  },
});

console.log('Before update');
bus.emit('ticket:updated', { id: 7, status: 'open' });
bus.emit('ticket:updated', { id: 42, status: 'resolved' });
console.log('After update');
bus.emit('error', new Error('feed unavailable'));
stop();
bus.emit('ticket:updated', { id: 42, status: 'open' });
console.log(`Remaining update listeners: ${bus.listenerCount('ticket:updated')}`);
console.log(`Remaining error listeners: ${bus.listenerCount('error')}`);
