// LAB: These two reads only need the ticket ID. They need not wait for each other.
export async function loadTicketView(ticketId, { loadTicket, loadActivity }) {
  const ticket = await loadTicket(ticketId);
  const activity = await loadActivity(ticketId);
  return { id: ticket.id, title: ticket.title, commentCount: activity.commentCount };
}
