import { formatTicket, needsAttention } from './ticket.js';
import statusNote from './legacy-status.cjs';

const ticket = { id: 17, status: 'open', title: 'Password reset' };

console.log(`${formatTicket(ticket)} — ${statusNote(ticket.status)}`);
console.log(`Needs attention: ${needsAttention(ticket)}`);
