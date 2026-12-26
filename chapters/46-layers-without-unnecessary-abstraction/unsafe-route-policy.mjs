import Fastify from 'fastify';
import { makeMemoryRepository } from './memory-repository.mjs';

// Deliberately wrong: the handler skips the business transition policy.
export function buildApp({ repository = makeMemoryRepository() } = {}) {
  const app = Fastify({ logger: false });
  app.patch('/tickets/:id/status', async (request, reply) => {
    const id = Number(request.params.id);
    const ticket = await repository.load(id);
    if (!ticket) return reply.code(404).send({ error: 'Ticket not found' });
    const changed = await repository.compareAndSetStatus(id, ticket.status, request.body.status);
    if (!changed) return reply.code(409).send({ error: 'Status conflict' });
    return { id: changed.id, title: changed.title, status: changed.status };
  });
  return app;
}
