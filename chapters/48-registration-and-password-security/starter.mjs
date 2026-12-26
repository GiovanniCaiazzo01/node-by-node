import Fastify from 'fastify';

export function buildApp({ pool }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A database pool is required');
  const app = Fastify();
  app.post('/users/register', async (_request, reply) => {
    // Lab: validate input, hash the password and insert with a UNIQUE-backed conflict path.
    return reply.code(501).send({ error: 'Implement registration' });
  });
  return app;
}
