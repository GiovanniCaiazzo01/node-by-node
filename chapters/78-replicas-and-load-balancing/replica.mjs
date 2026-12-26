import { createServer } from 'node:http';

const id = process.env.REPLICA_ID || 'local';
let requests = 0;

const server = createServer((request, response) => {
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' });
    response.end(JSON.stringify({ error: 'method not allowed' }));
    return;
  }
  if (request.url === '/ready') {
    response.end(JSON.stringify({ ready: true }));
    return;
  }
  if (request.url !== '/tickets') {
    response.writeHead(404);
    response.end(JSON.stringify({ error: 'not found' }));
    return;
  }
  requests += 1;
  response.end(JSON.stringify({
    replica: id,
    pid: process.pid,
    localRequests: requests,
    tickets: [{ id: 1, status: 'open' }],
  }));
});

process.on('message', (message) => {
  if (message?.type === 'stop') server.close(() => process.exit(0));
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  process.send?.({ type: 'ready', id, pid: process.pid, port });
  if (!process.send) console.log(`Replica ${id}: http://127.0.0.1:${port}`);
});
