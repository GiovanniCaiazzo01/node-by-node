// Construct this principal only from a verified, server-side session/account lookup.
// Never pass request.body, query parameters, or client-provided role claims here.
export function trustedPrincipal(account) {
  if (!Number.isSafeInteger(account?.id) || account.id <= 0) return null;
  if (account.role !== 'user' && account.role !== 'admin') return null;
  return Object.freeze({ id: account.id, role: account.role });
}

// The Chapter 50 tickets.id column is PostgreSQL integer (int4), not bigint.
export const MAX_TICKET_ID = 2_147_483_647;
const validId = (id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_TICKET_ID;

function publicTicket(ticket) {
  return { id: ticket.id, title: ticket.title, status: ticket.status };
}

export async function readTicket(repository, principal, ticketId) {
  if (!principal) return { kind: 'unauthenticated' };
  if (!validId(ticketId)) return { kind: 'invalid' };
  const ticket = await repository.findVisible(ticketId, principal.id, principal.role === 'admin');
  return ticket ? { kind: 'ok', ticket: publicTicket(ticket) } : { kind: 'not_found' };
}

export async function renameTicket(repository, principal, ticketId, newTitle) {
  if (!principal) return { kind: 'unauthenticated' };
  if (!validId(ticketId) || typeof newTitle !== 'string') return { kind: 'invalid' };
  const title = newTitle.trim();
  // PostgreSQL text cannot store a NUL character.
  if (title.length < 3 || title.length > 80 || title.includes('\0')) return { kind: 'invalid' };
  const ticket = await repository.renameVisible(ticketId, principal.id, principal.role === 'admin', title);
  return ticket ? { kind: 'ok', ticket: publicTicket(ticket) } : { kind: 'not_found' };
}
