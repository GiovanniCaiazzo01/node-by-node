import { Agent, createServer } from 'node:http';
import { once } from 'node:events';
import { probeTicket } from './client.js';

let nextConnection = 0;
const socketIds = new WeakMap();
const server = createServer((req, res) => {
  const connection = socketIds.get(req.socket);
  const body = 'Ticket T-42: Café access';
  res.writeHead(200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Connection': connection,
  });
  res.end(body);
});
server.on('connection', (socket) => socketIds.set(socket, ++nextConnection));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const agent = new Agent({ keepAlive: true, maxSockets: 1, maxFreeSockets: 1 });

try {
  const port = server.address().port;
  const first = await probeTicket(port, { agent });
  const second = await probeTicket(port, { agent });
  console.log(`First: ${first.status}, reused socket: ${first.reusedSocket}`);
  console.log(`Second: ${second.status}, reused socket: ${second.reusedSocket}`);
  console.log(`TCP connections accepted: ${nextConnection}`);
  console.log(second.body);
} finally {
  const closing = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  agent.destroy();
  server.closeAllConnections();
  await closing;
}
