import { formatTicket, needsAttention } from './ticket.js';
import type { Ticket } from './ticket.js';

const ticket: Ticket = { id: 27, status: 'open', title: 'Password reset' };

console.log(formatTicket(ticket));
console.log(`Needs attention: ${needsAttention(ticket)}`);
