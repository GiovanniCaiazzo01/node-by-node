// Every request resolves the current session through a dependency.
// No user or token is cached in a module variable.
export async function resolveTicket({ authorization, ticketId }, { readSession, readTicket }) {
  const bearer = typeof authorization === 'string'
    ? /^Bearer ([A-Za-z0-9_-]{24,128})$/.exec(authorization)
    : null;
  if (!bearer) return { status: 401, body: { error: 'authentication required' } };

  let session;
  try {
    session = await readSession(bearer[1]);
  } catch {
    return { status: 503, body: { error: 'session service unavailable' } };
  }
  if (!session || typeof session.userId !== 'string' || !session.userId) {
    return { status: 401, body: { error: 'authentication required' } };
  }

  let ticket;
  try {
    ticket = await readTicket(ticketId);
  } catch {
    return { status: 503, body: { error: 'ticket service unavailable' } };
  }
  // Hide whether a ticket belonging to someone else exists.
  if (!ticket || ticket.ownerId !== session.userId) {
    return { status: 404, body: { error: 'ticket not found' } };
  }
  return {
    status: 200,
    body: { ticket: { id: ticket.id, title: ticket.title, status: ticket.status } },
  };
}
