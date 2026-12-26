import { request } from 'node:http';
import { once } from 'node:events';
import { createRouterServer } from './router.js';

function call(port, path) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

const server = createRouterServer();
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const { port } = server.address();
  for (const path of ['/tickets/T-42?view=full', '/tickets?status=open',
    '/tickets?status=resolved', '/tickets?status=closed']) {
    const reply = await call(port, path);
    console.log(`GET ${path} -> ${reply.status}; body: ${reply.body}`);
  }
} finally {
  if (server.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}
