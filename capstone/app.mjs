import Fastify from 'fastify';
import { registerAuthRoutes } from '../chapters/49-login-sessions-and-tokens/routes.mjs';
import { registerCrudRoutes } from '../chapters/51-support-desk-crud/routes.mjs';
import { registerAdminRoutes } from '../chapters/52-administrative-workflows/routes.mjs';
import { installRequestLogs, requestLoggingOptions } from '../chapters/71-structured-logs-and-request-correlation/fastify-logging.mjs';
import { createRepository, registerAccount } from './db.mjs';

export function buildApp(pool, { logStream } = {}) {
  const app = Fastify({
    ...requestLoggingOptions(Fastify, logStream),
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  installRequestLogs(app);
  app.setErrorHandler((error, request, reply) => {
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'Invalid request' });
    }
    const code = typeof error.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(error.code) ? error.code : 'unknown';
    request.log.error({ event: 'http.handler_failed', code });
    return reply.code(500).send({ error: 'Service unavailable' });
  });
  app.get('/live', async () => ({ alive: true }));
  app.get('/ready', async (request, reply) => {
    try {
      await pool.query('SELECT 1 FROM support_desk.accounts LIMIT 1');
      return { ready: true };
    } catch {
      return reply.code(503).send({ ready: false });
    }
  });
  app.post('/users/register', {
    schema: {
      body: {
        type: 'object', additionalProperties: false, required: ['email', 'password'],
        properties: { email: { type: 'string', maxLength: 256 }, password: { type: 'string', maxLength: 256 } },
      },
    },
  }, async (request, reply) => {
    const result = await registerAccount(pool, request.body);
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid registration data' });
    if (result.kind === 'duplicate') return reply.code(409).send({ error: 'Account already exists' });
    return reply.code(201).send(result.user);
  });
  const repository = createRepository(pool);
  registerAuthRoutes(app, { store: repository });
  registerCrudRoutes(app, { repo: repository });
  registerAdminRoutes(app, { repository });
  return app;
}
