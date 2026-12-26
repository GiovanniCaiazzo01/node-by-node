import { formatTicket, needsAttention } from './ticket.js';
import type { Ticket } from './ticket.js';

// This assertion does not validate untrusted JSON at runtime.
const ticket = JSON.parse('{"id":41,"status":"waiting","title":"Email delivery stalled"}') as Ticket;

console.log(formatTicket(ticket));
console.log(`Needs attention: ${needsAttention(ticket)}`);
