import Fastify from 'fastify';

export function buildService({ resource }) {
  if (!resource || typeof resource.close !== 'function') {
    throw new TypeError('resource must provide close()');
  }
  const app = Fastify({ logger: false });
  let ready = true;

  app.get('/live', async () => ({ alive: true }));
  app.get('/ready', async (_request, reply) => {
    if (!ready) return reply.code(503).send({ ready: false });
    return { ready: true };
  });
  app.get('/desk/ping', async () => ({ beats: resource.beats ?? 0 }));

  // Fastify waits for the async onClose hook as part of app.close().
  app.addHook('onClose', async () => {
    await resource.close();
  });

  return {
    app,
    markUnready() { ready = false; }
  };
}
