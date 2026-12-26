import Fastify from 'fastify';
import cors from '@fastify/cors';

const permittedOrigin = 'https://desk.example.test';

export function buildApp() {
  const app = Fastify({ logger: false });

  // This is a browser read policy, not a server-side authorization rule.
  app.register(cors, {
    origin: [permittedOrigin],
    methods: ['GET'],
    allowedHeaders: ['x-training-key']
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('x-chapter', '44');
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error.validation) {
      return reply.code(400).send({ error: 'Invalid request' });
    }
    if (error.code === 'TICKET_NOT_FOUND') {
      return reply.code(404).send({ error: 'Ticket not found' });
    }
    request.log.error({ err: error }, 'Unexpected failure');
    return reply.code(500).send({ error: 'Internal Server Error' });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: 'Route not found' })
  );

  app.get('/health', async () => ({ ok: true }));

  app.register(async function deskRoutes(desk) {
    // This fixed token is only a lab gate. Real authentication comes later.
    desk.addHook('onRequest', async (request, reply) => {
      if (request.headers['x-training-key'] !== 'lab-only-key') {
        return reply.code(401).send({ error: 'Training key required' });
      }
    });

    desk.get('/tickets', async () => ({
      tickets: [{ id: 7, title: 'Example outage' }]
    }));

    desk.get('/tickets/:id', {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', pattern: '^[1-9][0-9]*$' } }
        }
      }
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
