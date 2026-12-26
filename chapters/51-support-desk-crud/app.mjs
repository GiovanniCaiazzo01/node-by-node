import Fastify from 'fastify';
import { createPgRepository } from './sql.mjs';
import { registerCrudRoutes } from './routes.mjs';

export function buildApp({ pool, now = () => Date.now(), repositoryFactory = createPgRepository }) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  app.setErrorHandler((error, request, reply) => {
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'Invalid request' });
    }
    request.log.error({ err: error }, 'Ticket request failed');
    return reply.code(500).send({ error: 'Service unavailable' });
  });
  registerCrudRoutes(app, { repo: repositoryFactory(pool), now });
  // The caller owns the database pool; app.close() does not close it.
  return app;
}
