import Fastify from 'fastify';

// Deliberately wrong: all checks look green even during shutdown.
export function buildService({ resource }) {
  const app = Fastify({ logger: false });
  app.get('/live', async () => ({ alive: true }));
  app.get('/ready', async () => ({ ready: true }));
  app.get('/desk/ping', async () => ({ beats: resource.beats ?? 0 }));
  return { app, markUnready() {} };
}
