// An injectable Fastify teaching slice, NOT the production session or SQL adapters.
// Real Chapter 51/52 domain functions are reused; the disposable repository is in memory.
import { randomBytes } from 'node:crypto';
import { getTicket } from '../51-support-desk-crud/service.mjs';
import { changeTicketStatus } from '../52-administrative-workflows/admin.mjs';
import { contract } from './contract.mjs';

const clone = value => structuredClone(value);
const errorSchema = contract.components.schemas.Error;
const ticketSchema = contract.components.schemas.Ticket;
const adminSchema = contract.components.schemas.AdminTicket;
const changeSchema = contract.components.schemas.StatusChange;
const idParams = {
  type: 'object', required: ['id'], additionalProperties: false,
  properties: { id: { type: 'integer', minimum: 1, maximum: 2147483647 } },
};
const documented = (description, schema) => ({ description, ...clone(schema) });
const errors = Object.fromEntries([
  [400, 'Invalid input'], [401, 'Authentication required'],
  [403, 'Administrator permission required'], [404, 'Ticket not found'],
  [409, 'Ticket changed or missing'],
].map(([code, description]) => [code, documented(description, errorSchema)]));
const bearerSecurity = [{ bearerAuth: [] }];

export async function buildFastifySlice({ omitAdminSecurity = false } = {}) {
  // Import on demand so the earlier dependency-free chapter exercises still run.
  const [{ default: Fastify }, { default: swagger }] = await Promise.all([
    import('fastify'), import('@fastify/swagger'),
  ]);
  const app = Fastify({
    logger: false,
    // Reject undeclared body fields, as the contract promises, instead of stripping them.
    ajv: { customOptions: { removeAdditional: false } },
  });
  // Register before the first route; dynamic generation reads route schemas.
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: clone(contract.info),
      components: { securitySchemes: clone(contract.components.securitySchemes) },
    },
  });

  // These are ephemeral identities for app.inject() only, not a login implementation.
  const sessions = new Map();
  function grant(id, role) {
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { id, role });
    return token;
  }
  const tokens = { owner: grant(1, 'user'), other: grant(2, 'user'), admin: grant(3, 'admin') };
  const tickets = new Map([
    [10, { id: 10, ownerId: 1, title: 'Cannot log in', description: 'Password reset fails', status: 'open', internalNote: 'private' }],
    [11, { id: 11, ownerId: 2, title: 'Billing question', description: 'Duplicate charge', status: 'open', internalNote: 'private' }],
  ]);
  const repository = {
    async findOwned(id, ownerId) {
      const ticket = tickets.get(id);
      return ticket?.ownerId === ownerId ? { ...ticket } : null;
    },
    async changeIfStatus(id, expectedStatus, status) {
      const ticket = tickets.get(id);
      if (!ticket || ticket.status !== expectedStatus) return null;
      ticket.status = status;
      return { ...ticket };
    },
  };
  // Runs as onRequest: strangers are refused before their body is parsed or validated.
  async function authenticate(request, reply) {
    reply.header('Cache-Control', 'no-store');
    const header = request.headers.authorization;
    const match = typeof header === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(header);
    request.principal = match ? sessions.get(match[1]) : null;
    if (!request.principal) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
  }
  app.setErrorHandler((error, request, reply) => {
    if (error.validation) return reply.code(400).send({ error: 'Invalid ticket input' });
    return reply.code(500).send({ error: 'Internal error' });
  });
  app.get('/tickets/:id', {
    onRequest: authenticate,
    schema: {
      operationId: 'getOwnTicket', summary: 'Read one of your own tickets',
      tags: ['tickets'], security: bearerSecurity,
      params: clone(idParams),
      response: { 200: documented('Ticket found', ticketSchema),
        400: errors[400], 401: errors[401], 404: errors[404] },
    },
  }, async (request, reply) => {
    const result = await getTicket(repository, request.principal, request.params.id);
    if (result.kind === 'ok') return reply.code(200).send(result.ticket);
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid ticket ID' });
    return reply.code(404).send({ error: 'Ticket not found' });
  });
  app.patch('/admin/tickets/:id/status', {
    onRequest: authenticate,
    schema: {
      operationId: 'changeAdminStatus', summary: 'Advance a ticket with an expected old status',
      tags: ['administration'],
      ...(!omitAdminSecurity ? { security: bearerSecurity } : {}),
      params: clone(idParams), body: clone(changeSchema),
      response: { 200: documented('Status changed', adminSchema),
        400: errors[400], 401: errors[401], 403: errors[403], 409: errors[409] },
    },
  }, async (request, reply) => {
    const result = await changeTicketStatus(repository, request.principal,
      request.params.id, request.body);
    if (result.kind === 'ok') return reply.code(200).send(result.ticket);
    if (result.kind === 'forbidden') return reply.code(403).send({ error: 'Administrator role required' });
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid ticket input' });
    return reply.code(409).send({ error: 'Ticket status changed or missing' });
  });
  await app.ready();
  return { app, tokens };
}
