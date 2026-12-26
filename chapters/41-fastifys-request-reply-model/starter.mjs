import Fastify from 'fastify';

export function buildApp() {
  const app = Fastify({ logger: false });
  const tickets = [{ id: 101, title: 'Printer not working' }];
  let nextId = 102;

  // Task 1: GET /tickets/:id; use tickets and distinguish 400 from 404.
  app.get('/tickets/:id', async (_request, reply) => {
    return reply.code(501).send({ error: 'Implement GET /tickets/:id' });
  });

  // Task 2: POST /tickets; check body.title before assigning nextId.
  app.post('/tickets', async (_request, reply) => {
    return reply.code(501).send({ error: 'Implement POST /tickets' });
  });

  return app;
}
