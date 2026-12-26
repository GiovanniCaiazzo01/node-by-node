import Fastify from 'fastify';
import { createTicketService } from './service.mjs';
import { makeMemoryRepository } from './memory-repository.mjs';

export function buildApp({ repository = makeMemoryRepository() } = {}) {
  const app = Fastify({ logger: false, ajv: { customOptions: { coerceTypes: false } } });
  const service = createTicketService(repository);

  app.patch('/tickets/:id/status', {
    schema: {
      params: {
        type: 'object', required: ['id'],
        properties: { id: { type: 'string', pattern: '^[1-9][0-9]*$' } }
      },
      body: {
        type: 'object', required: ['status'],
        properties: { status: { type: 'string', enum: ['open', 'in_progress', 'resolved'] } }
      },
      response: {
        200: {
          type: 'object', required: ['id', 'title', 'status'],
          properties: {
            id: { type: 'integer' }, title: { type: 'string' }, status: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const result = await service.changeStatus(Number(request.params.id), request.body.status);
    if (result.kind === 'invalid_input') return reply.code(400).send({ error: 'Invalid ticket request' });
    if (result.kind === 'not_found') return reply.code(404).send({ error: 'Ticket not found' });
    if (result.kind === 'conflict') return reply.code(409).send({ error: 'Status transition not allowed' });
    const { id, title, status } = result.ticket;
    return { id, title, status };
  });

  return app;
}
