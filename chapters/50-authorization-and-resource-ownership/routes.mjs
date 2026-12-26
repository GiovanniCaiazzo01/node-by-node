import { currentUser } from '../49-login-sessions-and-tokens/auth.mjs';
import { MAX_TICKET_ID, readTicket, renameTicket, trustedPrincipal } from './policy.mjs';

// Authentication is checked on every route before a ticket operation runs.
export function registerTicketRoutes(app, { access, now = () => Date.now() }) {
  if (!access || typeof access.findActiveSession !== 'function' ||
      typeof access.findVisible !== 'function' || typeof access.renameVisible !== 'function') {
    throw new TypeError('A session and ticket access adapter is required');
  }
  // Runs as onRequest: strangers are refused before their body is parsed or validated.
  async function authenticate(request, reply) {
    reply.header('Cache-Control', 'no-store');
    const account = await currentUser(access, request.headers.authorization, now);
    const principal = trustedPrincipal(account);
    if (!principal) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
    request.principal = principal;
  }
  function ticketId(value) {
    if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id <= MAX_TICKET_ID ? id : null;
  }
  function respond(result, reply) {
    if (result.kind === 'ok') return reply.code(200).send(result.ticket);
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid ticket input' });
    if (result.kind === 'unauthenticated') return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
    return reply.code(404).send({ error: 'Ticket not found' });
  }
  app.get('/tickets/:id', { onRequest: authenticate }, async (request, reply) => {
    const id = ticketId(request.params.id);
    if (id === null) return reply.code(400).send({ error: 'Invalid ticket ID' });
    return respond(await readTicket(access, request.principal, id), reply);
  });
  app.patch('/tickets/:id/title', {
    onRequest: authenticate,
    schema: {
      body: {
        type: 'object', additionalProperties: false, required: ['title'],
        properties: { title: { type: 'string', minLength: 3, maxLength: 80 } },
      },
    },
  }, async (request, reply) => {
    const id = ticketId(request.params.id);
    if (id === null) return reply.code(400).send({ error: 'Invalid ticket ID' });
    return respond(await renameTicket(access, request.principal, id, request.body?.title), reply);
  });
}
