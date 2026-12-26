import Fastify from 'fastify';
import cors from '@fastify/cors';

// Intentionally wrong: browser-origin reflection and raw error exposure.
export function buildApp() {
  const app = Fastify({ logger: false });
  app.register(cors, { origin: true, methods: ['GET'], allowedHeaders: ['x-training-key'] });
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('x-chapter', '44');
    return payload;
  });
  app.setErrorHandler((error, _request, reply) => {
    if (error.validation) return reply.code(400).send({ error: 'Invalid request' });
    if (error.code === 'TICKET_NOT_FOUND') return reply.code(404).send({ error: 'Ticket not found' });
    return reply.code(500).send({ error: error.message }); // Exposes internal text.
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'Route not found' }));
  app.get('/health', async () => ({ ok: true }));
  app.register(async function deskRoutes(desk) {
    desk.addHook('onRequest', async (request, reply) => {
      if (request.headers['x-training-key'] !== 'lab-only-key') {
        return reply.code(401).send({ error: 'Training key required' });
      }
    });
    desk.get('/tickets', async () => ({ tickets: [{ id: 7, title: 'Example outage' }] }));
    desk.get('/tickets/:id', {
      schema: { params: {
        type: 'object', required: ['id'],
        properties: { id: { type: 'string', pattern: '^[1-9][0-9]*$' } }
      } }
    }, async (request) => {
      if (request.params.id !== '7') {
        const error = new Error('Ticket not found');
        error.code = 'TICKET_NOT_FOUND';
        throw error;
      }
      return { id: 7, title: 'Example outage' };
    });
    desk.get('/crash', async () => {
      throw new Error('training-only internal diagnostic: connection string example');
    });
  }, { prefix: '/desk' });
  return app;
}
