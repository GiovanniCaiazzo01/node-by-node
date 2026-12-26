import Fastify from 'fastify';
import { registerCrudRoutes } from '../51-support-desk-crud/routes.mjs';
import { registerAdminRoutes } from '../52-administrative-workflows/routes.mjs';
import { createSharedRepository } from './sql.mjs';

export function buildApp({ pool, now = () => Date.now() }) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  app.setErrorHandler((error, request, reply) => {
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'Invalid request' });
    }
    request.log.error({ err: error }, 'Integration request failed');
    return reply.code(500).send({ error: 'Service unavailable' });
  });
  const repo = createSharedRepository(pool);
  registerCrudRoutes(app, { repo, now });
  registerAdminRoutes(app, { repository: repo, now });
  // The checker owns and closes the pool. The app does not listen on a port.
  return app;
}
