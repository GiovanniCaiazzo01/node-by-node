import { currentUser } from '../49-login-sessions-and-tokens/auth.mjs';
import { trustedPrincipal } from '../50-authorization-and-resource-ownership/policy.mjs';
import { createTicket, listTickets, getTicket, editTicket, deleteTicket } from './service.mjs';

export function registerCrudRoutes(app, { repo, now = () => Date.now() }) {
  if (!repo || typeof repo.findActiveSession !== 'function' ||
      ['createOwned', 'listOwned', 'findOwned', 'editOwned', 'deleteOwned']
        .some(name => typeof repo[name] !== 'function')) {
    throw new TypeError('A session-backed ticket repository is required');
  }
  // Runs as onRequest: strangers are refused before their body is parsed or validated.
  async function authenticate(request, reply) {
    reply.header('Cache-Control', 'no-store');
    const account = await currentUser(repo, request.headers.authorization, now);
    request.principal = trustedPrincipal(account);
    if (!request.principal) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
  }
  function idFrom(request) {
    const raw = request.params?.id;
    if (typeof raw !== 'string' || !/^[1-9][0-9]*$/.test(raw)) return null;
    const id = Number(raw);
    return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
  }
  function respond(reply, result) {
    if (result.kind === 'created') return reply.code(201).send(result.ticket);
    if (result.kind === 'ok') return reply.code(200).send(result.tickets ?? result.ticket);
    if (result.kind === 'deleted') return reply.code(204).send();
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid ticket input' });
    if (result.kind === 'unauthenticated') return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
    return reply.code(404).send({ error: 'Ticket not found' });
  }
  const options = { onRequest: authenticate };
  app.post('/tickets', options, async (request, reply) =>
    respond(reply, await createTicket(repo, request.principal, request.body)));
  app.get('/tickets', options, async (request, reply) =>
    respond(reply, await listTickets(repo, request.principal)));
  app.get('/tickets/:id', options, async (request, reply) => {
    const id = idFrom(request);
    return id === null ? reply.code(400).send({ error: 'Invalid ticket ID' })
      : respond(reply, await getTicket(repo, request.principal, id));
  });
  app.patch('/tickets/:id', options, async (request, reply) => {
    const id = idFrom(request);
    return id === null ? reply.code(400).send({ error: 'Invalid ticket ID' })
      : respond(reply, await editTicket(repo, request.principal, id, request.body));
  });
  app.delete('/tickets/:id', options, async (request, reply) => {
    const id = idFrom(request);
    return id === null ? reply.code(400).send({ error: 'Invalid ticket ID' })
      : respond(reply, await deleteTicket(repo, request.principal, id));
  });
}
