import Fastify from 'fastify';

// Implement the independent lab. Keep the factory signature for check.mjs.
export function buildApp({ pool, ownerId = 1 }) {
  if (!pool || !Number.isSafeInteger(ownerId) || ownerId < 1) throw new Error('Invalid setup');
  const app = Fastify({ logger: false });
  app.addHook('onClose', async () => pool.end());
  app.get('/tickets/:id', async (_request, reply) => reply.code(501).send({ error: 'Not implemented' }));
  app.patch('/tickets/:id/status', async (_request, reply) => reply.code(501).send({ error: 'Not implemented' }));
  return app;
}
