import Fastify from 'fastify';

export function buildApp() {
  const app = Fastify();
  // Add a body schema, a public response schema and a private ticket store.
  app.post('/tickets', async (_request, reply) => reply.code(501).send({ error: 'Implement POST' }));
  app.get('/tickets/:id', async (_request, reply) => reply.code(501).send({ error: 'Implement GET' }));
  return app;
}
