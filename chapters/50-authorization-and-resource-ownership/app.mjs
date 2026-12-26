import Fastify from 'fastify';
import { createPgAccess } from './sql.mjs';
import { registerTicketRoutes } from './routes.mjs';

export function buildApp({ pool, now = () => Date.now() }) {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } });
  app.setErrorHandler((error, request, reply) => {
    if (error.validation || (error.statusCode >= 400 && error.statusCode < 500)) {
      return reply.code(error.statusCode ?? 400).send({ error: 'Invalid request' });
    }
    request.log.error({ err: error }, 'Ticket request failed');
    return reply.code(500).send({ error: 'Service unavailable' });
  });
  registerTicketRoutes(app, { access: createPgAccess(pool), now });
  // The caller owns the pool; app.close() must not end it.
  return app;
}
