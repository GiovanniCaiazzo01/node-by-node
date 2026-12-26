import { formatTicket, needsAttention } from './ticket.js';
import type { Ticket } from './ticket.js';

const ticket: Ticket = { id: 28, status: 'resolved', title: 'Email notifications' };

console.log(formatTicket(ticket));
console.log(`Needs attention: ${needsAttention(ticket)}`);
