// The principal must come from a verified session, never from an HTTP body.
const hasPrincipal = (principal) =>
  Number.isSafeInteger(principal?.id) && principal.id > 0 &&
  (principal.role === 'user' || principal.role === 'admin');
// The SQL schema uses PostgreSQL integer (int4), not JavaScript's larger safe-integer range.
const validId = (id) => Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647;
const isObject = (value) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

function validatedFields(input, { partial }) {
  if (!isObject(input)) return null;
  const keys = Object.keys(input);
  if (keys.some((key) => key !== 'title' && key !== 'description')) return null;
  if (partial ? keys.length === 0 : keys.length !== 2) return null;
  const out = {};
  for (const key of keys) {
    if (typeof input[key] !== 'string') return null;
    const value = input[key].trim();
    const max = key === 'title' ? 80 : 500;
    // PostgreSQL text cannot store a NUL character.
    if (value.length < 3 || value.length > max || value.includes('\0')) return null;
    out[key] = value;
  }
  return out;
}

const publicTicket = ({ id, title, description, status }) =>
  ({ id, title, description, status });

export async function createTicket(repo, principal, input) {
  if (!hasPrincipal(principal)) return { kind: 'unauthenticated' };
  const fields = validatedFields(input, { partial: false });
  if (!fields) return { kind: 'invalid' };
  const ticket = await repo.createOwned(principal.id, fields);
  return { kind: 'created', ticket: publicTicket(ticket) };
}

export async function listTickets(repo, principal) {
  if (!hasPrincipal(principal)) return { kind: 'unauthenticated' };
  const tickets = await repo.listOwned(principal.id);
  return { kind: 'ok', tickets: tickets.map(publicTicket) };
}

export async function getTicket(repo, principal, id) {
  if (!hasPrincipal(principal)) return { kind: 'unauthenticated' };
  if (!validId(id)) return { kind: 'invalid' };
  const ticket = await repo.findOwned(id, principal.id);
  return ticket ? { kind: 'ok', ticket: publicTicket(ticket) } : { kind: 'not_found' };
}

export async function editTicket(repo, principal, id, input) {
  if (!hasPrincipal(principal)) return { kind: 'unauthenticated' };
  if (!validId(id)) return { kind: 'invalid' };
  const fields = validatedFields(input, { partial: true });
  if (!fields) return { kind: 'invalid' };
  const ticket = await repo.editOwned(id, principal.id, fields);
  return ticket ? { kind: 'ok', ticket: publicTicket(ticket) } : { kind: 'not_found' };
}

export async function deleteTicket(repo, principal, id) {
  if (!hasPrincipal(principal)) return { kind: 'unauthenticated' };
  if (!validId(id)) return { kind: 'invalid' };
  const deleted = await repo.deleteOwned(id, principal.id);
  return { kind: deleted ? 'deleted' : 'not_found' };
}
