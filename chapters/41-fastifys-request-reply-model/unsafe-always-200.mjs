import Fastify from 'fastify';

// Deliberately incorrect: ignores the requested ID and accepts invalid input.
export function buildApp() {
  const app = Fastify({ logger: false });
  app.get('/tickets/:id', async () => ({ id: 101, title: 'Printer not working' }));
  app.post('/tickets', async request => ({ id: 102, title: request.body?.title }));
  return app;
}
