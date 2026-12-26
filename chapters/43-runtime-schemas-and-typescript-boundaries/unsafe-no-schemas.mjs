import Fastify from 'fastify';

export function buildApp() {
  const app = Fastify();
  const tickets = [];
  let nextId = 101;
  app.post('/tickets', async (request, reply) => {
    const ticket = {
      id: nextId++, title: request.body?.title ?? null,
      status: 'open', ownerId: 1, internalNote: 'Leaked staff note'
    };
    tickets.push(ticket);
    return reply.code(201).header('location', `/tickets/${ticket.id}`).send(ticket);
  });
  app.get('/tickets/:id', async (request, reply) => {
    const ticket = tickets.find((item) => item.id === Number(request.params.id));
    return ticket ?? reply.code(404).send({ error: 'Not Found' });
  });
  return app;
}
