module.exports = function ticketLabel(ticket) {
  return `#${ticket.id} [${ticket.status}] ${ticket.title}`;
};
