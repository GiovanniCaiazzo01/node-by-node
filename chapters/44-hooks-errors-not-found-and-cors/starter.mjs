import Fastify from 'fastify';
import cors from '@fastify/cors';

export function buildApp() {
  const app = Fastify({ logger: false });
  // TODO: register CORS with a single permitted browser origin and GET method.
  app.register(cors, { origin: false });

  // TODO: add an onSend hook that sets x-chapter: 44.
  // TODO: install an error handler that hides unexpected error messages.
  // TODO: install a separate route-not-found handler.
  app.get('/health', async () => ({ ok: true }));

  app.register(async function deskRoutes(desk) {
    // TODO: an onRequest hook should require x-training-key: lab-only-key for this group.
    desk.get('/tickets', async (_request, reply) =>
      reply.code(501).send({ error: 'Implement ticket listing' })
    );
    // TODO: add /tickets/:id with 400, 404 and 200 outcomes.
    // TODO: add /crash to exercise the sanitized error response.
  }, { prefix: '/desk' });

  return app;
}
