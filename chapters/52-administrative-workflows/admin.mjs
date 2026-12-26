// The caller must supply a principal from a verified server-side session.
const STATUSES = new Set(['open', 'in_progress', 'resolved']);
const MAX_TICKET_ID = 2_147_483_647; // The PostgreSQL integer column bound.
const isPlain = (value) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const validPrincipal = (principal) => Number.isSafeInteger(principal?.id) &&
  principal.id > 0 && (principal.role === 'user' || principal.role === 'admin');
const publicTicket = ({ id, ownerId, title, description, status }) =>
  ({ id, ownerId, title, description, status });

function parseFilters(input) {
  if (!isPlain(input) || Object.keys(input).some((key) =>
    !['status', 'q', 'after', 'limit'].includes(key))) return null;
  const { status, q, after, limit = 3 } = input;
  if (status !== undefined && !STATUSES.has(status)) return null;
  if (after !== undefined && (!Number.isSafeInteger(after) || after < 1 || after > MAX_TICKET_ID)) return null;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20) return null;
  if (q !== undefined && (typeof q !== 'string' || q.trim().length < 1 ||
    q.trim().length > 80 || q.includes('\0'))) return null; // PostgreSQL text cannot contain NUL.
  return { status, q: q?.trim(), after, limit };
}

export async function listAdminQueue(repository, principal, filters = {}) {
  if (!validPrincipal(principal)) return { kind: 'unauthenticated' };
  if (principal.role !== 'admin') return { kind: 'forbidden' };
  const parsed = parseFilters(filters);
  if (!parsed) return { kind: 'invalid' };
  const { rows, hasMore } = await repository.search(parsed);
  return {
    kind: 'ok', tickets: rows.map(publicTicket),
    nextAfter: hasMore ? rows.at(-1).id : null,
  };
}

export async function changeTicketStatus(repository, principal, id, change) {
  if (!validPrincipal(principal)) return { kind: 'unauthenticated' };
  if (principal.role !== 'admin') return { kind: 'forbidden' };
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_TICKET_ID || !isPlain(change) ||
    Object.keys(change).length !== 2 ||
    !Object.hasOwn(change, 'expectedStatus') || !Object.hasOwn(change, 'status')) {
    return { kind: 'invalid' };
  }
  const { expectedStatus, status } = change;
  if (!STATUSES.has(expectedStatus) || !STATUSES.has(status) ||
    !((expectedStatus === 'open' && status === 'in_progress') ||
      (expectedStatus === 'in_progress' && status === 'resolved'))) {
    return { kind: 'invalid' };
  }
  // One conditional write: never read, check, then issue an unrestricted write.
  const updated = await repository.changeIfStatus(id, expectedStatus, status);
  return updated ? { kind: 'ok', ticket: publicTicket(updated) } : { kind: 'conflict' };
}
