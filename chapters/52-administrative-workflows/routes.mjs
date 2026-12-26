import { currentUser } from '../49-login-sessions-and-tokens/auth.mjs';
import { trustedPrincipal } from '../50-authorization-and-resource-ownership/policy.mjs';
import { listAdminQueue, changeTicketStatus } from './admin.mjs';

const positiveInteger = value => typeof value === 'string' && /^[1-9][0-9]*$/.test(value) &&
  Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647;

// HTTP parameters are strings; the domain service accepts numbers instead.
export function parseAdminQuery(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !['status', 'q', 'after', 'limit'].includes(key))) return null;
  const filters = {};
  for (const field of ['status', 'q']) {
    if (input[field] !== undefined) filters[field] = input[field];
  }
  for (const field of ['after', 'limit']) {
    if (input[field] !== undefined) {
      if (!positiveInteger(input[field])) return null;
      filters[field] = Number(input[field]);
    }
  }
  return filters;
}

export function registerAdminRoutes(app, { repository, now = () => Date.now() }) {
  if (!repository || ['findActiveSession', 'search', 'changeIfStatus']
    .some(method => typeof repository[method] !== 'function')) {
    throw new TypeError('A session-backed administrator repository is required');
  }
  // Runs as onRequest: strangers are refused before their body is parsed or validated.
  async function authenticate(request, reply) {
    reply.header('Cache-Control', 'no-store');
    const account = await currentUser(repository, request.headers.authorization, now);
    request.principal = trustedPrincipal(account);
    if (!request.principal) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
  }
  function sendResult(reply, result) {
    if (result.kind === 'ok') return reply.code(200).send(result.tickets
      ? { tickets: result.tickets, nextAfter: result.nextAfter } : result.ticket);
    if (result.kind === 'forbidden') return reply.code(403).send({ error: 'Administrator role required' });
    if (result.kind === 'unauthenticated') return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid administrator input' });
    return reply.code(409).send({ error: 'Ticket status changed or ticket missing' });
  }
  app.get('/admin/tickets', { onRequest: authenticate }, async (request, reply) => {
    const filters = parseAdminQuery(request.query);
    if (filters === null) return reply.code(400).send({ error: 'Invalid search filters' });
    return sendResult(reply, await listAdminQueue(repository, request.principal, filters));
  });
  app.patch('/admin/tickets/:id/status', { onRequest: authenticate }, async (request, reply) => {
    const raw = request.params?.id;
    if (!positiveInteger(raw)) return reply.code(400).send({ error: 'Invalid ticket ID' });
    return sendResult(reply, await changeTicketStatus(repository, request.principal,
      Number(raw), request.body));
  });
}
