import ticketLabel from 'ticket-label';

const ticket = { id: 18, status: 'resolved', title: 'Cannot log in' };
console.log(ticketLabel(ticket));
