import type { Ticket } from '../src/ticket.js';

// "waiting" is not a member of TicketStatus.
const ticket: Ticket = { id: 29, status: 'waiting', title: 'Broken status' };
console.log(ticket.title);
