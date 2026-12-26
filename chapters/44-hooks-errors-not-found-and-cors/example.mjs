import Fastify from 'fastify';

// This list belongs to one demonstration app, not to global application state.
export function buildExampleApp() {
  const app = Fastify({ logger: false });
  const events = [];

  app.addHook('onRequest', async () => { events.push('onRequest'); });
  app.addHook('preHandler', async () => { events.push('preHandler'); });
  app.addHook('onSend', async (_request, _reply, payload) => {
    events.push('onSend');
    return payload;
  });
  app.get('/demo', async () => {
    events.push('handler');
    return { ok: true };
  });

  return { app, events };
}
