export async function loadTicketView(ticketId, { loadTicket, loadActivity }) {
  // Both calls depend only on ticketId. Start both before awaiting either result.
  const [ticket, activity] = await Promise.all([
    loadTicket(ticketId),
    loadActivity(ticketId),
  ]);
  return { id: ticket.id, title: ticket.title, commentCount: activity.commentCount };
}
