import Fastify from 'fastify';

const app = Fastify({ logger: false });
let ready = true;
app.get('/live', async () => ({ alive: true }));
app.get('/ready', async (_request, reply) => {
  if (!ready) return reply.code(503).send({ ready: false });
  return { ready: true };
});

try {
  await app.ready();
  for (const phase of ['serving', 'draining']) {
    if (phase === 'draining') ready = false;
    const response = await app.inject({ method: 'GET', url: '/ready' });
    console.log(`${phase}: ${response.statusCode} ${response.body}`);
  }
} finally {
  await app.close();
}
