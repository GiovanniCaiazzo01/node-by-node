import { get } from 'node:http';
import { once } from 'node:events';
import { createTicketServer } from './server.js';

function readResponse(port, path) {
  return new Promise((resolve, reject) => {
    const request = get({ host: '127.0.0.1', port, path, agent: false }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      response.on('error', reject);
    });
    request.on('error', reject);
  });
}

const server = createTicketServer();
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const { port } = server.address();
  for (const path of ['/tickets/T-42', '/health', '/missing']) {
    const reply = await readResponse(port, path);
    console.log(`GET ${path} -> ${reply.status}; body: ${reply.body || '(none)'}`);
  }
} finally {
  if (server.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}
