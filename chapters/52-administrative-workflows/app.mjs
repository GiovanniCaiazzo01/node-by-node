import Fastify from 'fastify';
import { createPgAdminRepository } from './sql.mjs';
import { registerAdminRoutes } from './routes.mjs';

export function buildApp({ pool, now = () => Date.now(), repositoryFactory = createPgAdminRepository }) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  app.setErrorHandler((error, request, reply) => {
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'Invalid request' });
    }
    request.log.error({ err: error }, 'Administrator request failed');
    return reply.code(500).send({ error: 'Service unavailable' });
  });
  registerAdminRoutes(app, { repository: repositoryFactory(pool), now });
  // Pool ownership belongs to the calling script, not the Fastify instance.
  return app;
}
