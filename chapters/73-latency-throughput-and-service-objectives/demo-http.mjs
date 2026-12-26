import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';

export async function observeLocalRequests() {
  const server = createServer((request, reply) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method !== 'GET' || !['/ok', '/slow', '/fail'].includes(path)) {
      reply.writeHead(404).end();
      return;
    }
    const finish = () => {
      const status = path === '/fail' ? 503 : 200;
      reply.writeHead(status, { 'content-type': 'application/json' });
      reply.end(JSON.stringify({ ticket: 'sample', status }));
    };
    if (path === '/slow') setTimeout(finish, 40);
    else finish();
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    const paths = ['/ok', '/ok', '/slow', '/fail'];
    const begin = performance.now();
    const samples = [];
    for (const path of paths) {
      const start = performance.now();
      const response = await fetch(`http://127.0.0.1:${port}${path}`, {
        signal: AbortSignal.timeout(1000),
      });
      await response.arrayBuffer();
      samples.push({ status: response.status, durationMs: performance.now() - start });
    }
    return { samples, elapsedMs: performance.now() - begin };
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
