import Fastify from 'fastify';
import { createTicketRepository } from './db.mjs';

const MAX_TICKET_ID = 2_147_483_647; // tickets.id is a PostgreSQL integer.
const params = {
  type: 'object', required: ['id'],
  properties: { id: { type: 'string', pattern: '^[1-9][0-9]*$' } },
};
const publicTicket = {
  type: 'object', required: ['id', 'title', 'status'],
  properties: {
    id: { type: 'integer' }, title: { type: 'string' }, status: { type: 'string' },
  },
};

export function buildApp({ pool, ownerId = 1, repositoryFactory = createTicketRepository }) {
  if (!pool || !Number.isSafeInteger(ownerId) || ownerId < 1) {
    throw new Error('A pool and a trusted positive owner ID are required');
  }
  const app = Fastify({ logger: false, ajv: { customOptions: { coerceTypes: false } } });
  const repository = repositoryFactory(pool);
  app.addHook('onClose', async () => pool.end());

  app.get('/tickets/:id', { schema: { params, response: { 200: publicTicket } } },
    async (request, reply) => {
      const id = Number(request.params.id);
      if (id > MAX_TICKET_ID) return reply.code(400).send({ error: 'Invalid ID' });
      const ticket = await repository.getForOwner(id, ownerId);
      if (!ticket) return reply.code(404).send({ error: 'Ticket not found' });
      return ticket;
    });

  app.patch('/tickets/:id/status', {
    schema: {
      params,
      body: {
        type: 'object', required: ['status'], additionalProperties: false,
        properties: { status: { type: 'string', enum: ['in_progress', 'resolved'] } },
      },
      response: { 200: publicTicket },
    },
  }, async (request, reply) => {
    const id = Number(request.params.id);
    if (id > MAX_TICKET_ID) return reply.code(400).send({ error: 'Invalid ID' });
    const result = await repository.changeStatus(id, ownerId, request.body.status);
    if (result.kind === 'not_found') return reply.code(404).send({ error: 'Ticket not found' });
    if (result.kind === 'conflict') return reply.code(409).send({ error: 'Status conflict' });
    return result.ticket;
  });
  return app;
}
