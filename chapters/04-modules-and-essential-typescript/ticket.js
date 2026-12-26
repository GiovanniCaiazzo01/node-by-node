export function formatTicket(ticket) {
  return `#${ticket.id} [${ticket.status}] ${ticket.title}`;
}

export function needsAttention(ticket) {
  return ticket.status === 'open';
}
