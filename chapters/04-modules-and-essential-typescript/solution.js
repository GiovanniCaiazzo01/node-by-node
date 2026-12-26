import { formatTicket, needsAttention } from './ticket.js';
import statusNote from './legacy-status.cjs';

const ticket = { id: 18, status: 'resolved', title: 'Cannot log in' };

console.log(`${formatTicket(ticket)} — ${statusNote(ticket.status)}`);
console.log(`Needs attention: ${needsAttention(ticket)}`);
