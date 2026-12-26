// DELIBERATELY WRONG: a previous user's identity survives a missing or failed lookup.
let lastSession;
export async function resolveTicket({ authorization, ticketId }, { readSession, readTicket }) {
  const bearer = typeof authorization === 'string'
    ? /^Bearer ([A-Za-z0-9_-]{24,128})$/.exec(authorization)
    : null;
  if (!bearer) return { status: 401, body: { error: 'authentication required' } };
  let session;
  try {
    session = await readSession(bearer[1]);
  } catch {
    session = lastSession;
  }
  session ||= lastSession;
  if (!session) return { status: 401, body: { error: 'authentication required' } };
  lastSession = session;
  const ticket = await readTicket(ticketId);
  if (!ticket || ticket.ownerId !== session.userId) {
    return { status: 404, body: { error: 'ticket not found' } };
  }
  return { status: 200, body: { ticket: { id: ticket.id, title: ticket.title, status: ticket.status } } };
}
