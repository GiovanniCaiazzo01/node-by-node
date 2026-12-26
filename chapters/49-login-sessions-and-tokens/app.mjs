import Fastify from 'fastify';
import { createPgStore } from './store.mjs';
import { registerAuthRoutes } from './routes.mjs';

// The caller owns the pool; closing an injected app must not end shared resources.
export function buildApp({ pool, now = () => Date.now() }) {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  app.setErrorHandler((error, request, reply) => {
    if (error.validation || (error.statusCode >= 400 && error.statusCode < 500)) {
      return reply.code(error.statusCode ?? 400).send({ error: 'Invalid request' });
    }
    request.log.error({ err: error }, 'Authentication request failed');
    return reply.code(500).send({ error: 'Authentication unavailable' });
  });
  registerAuthRoutes(app, { store: createPgStore(pool), now });
  return app;
}
