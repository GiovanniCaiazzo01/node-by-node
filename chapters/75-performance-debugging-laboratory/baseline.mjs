// An intentionally serialized implementation kept for a repeatable "before" comparison.
export async function loadTicketView(ticketId, { loadTicket, loadActivity }) {
  const ticket = await loadTicket(ticketId);
  const activity = await loadActivity(ticketId);
  return { id: ticket.id, title: ticket.title, commentCount: activity.commentCount };
}
