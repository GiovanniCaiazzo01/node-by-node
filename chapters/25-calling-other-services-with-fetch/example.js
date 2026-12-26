import { createServer } from 'node:http';
import { once } from 'node:events';
import { fetchTicket, UpstreamError } from './client.js';

const server = createServer((request, response) => {
  if (request.url === '/tickets/T-42') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ id: 'T-42', title: 'Café login', status: 'open' }));
  } else {
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'unavailable' }));
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  console.log(await fetchTicket(origin, 'T-42'));
  try {
    await fetchTicket(origin, 'T-99');
  } catch (error) {
    if (!(error instanceof UpstreamError)) throw error;
    console.log(`Upstream failure: ${error.kind}, HTTP ${error.status}`);
  }
} finally {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()));
}
