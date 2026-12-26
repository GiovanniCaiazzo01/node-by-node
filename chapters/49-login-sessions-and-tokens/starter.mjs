import Fastify from 'fastify';

// Complete the lab by implementing the authentication contract.
export function buildApp({ pool, now = () => Date.now() }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pool is required');
  const app = Fastify();
  app.post('/auth/login', async (_request, reply) => reply.code(501).send({ error: 'Not implemented' }));
  app.get('/auth/me', async (_request, reply) => reply.code(501).send({ error: 'Not implemented' }));
  app.post('/auth/logout', async (_request, reply) => reply.code(501).send({ error: 'Not implemented' }));
  return app;
}
