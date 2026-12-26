import Fastify from 'fastify';

// Finish the readiness transition and resource cleanup in the lab.
export function buildService({ resource }) {
  const app = Fastify({ logger: false });
  app.get('/live', async () => ({ alive: true }));
  app.get('/ready', async () => ({ ready: true }));
  app.get('/desk/ping', async () => ({ beats: resource.beats ?? 0 }));

  return {
    app,
    markUnready() {
      // TODO: a draining service must no longer report ready.
    }
  };
}
