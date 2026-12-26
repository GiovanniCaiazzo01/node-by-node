import { createServer } from 'node:http';
import { resolveTicket } from './identity.mjs';

const label = process.env.REPLICA_ID || 'local';
const storePort = Number(process.env.STORE_PORT);
if (!Number.isInteger(storePort) || storePort < 1 || storePort > 65535) {
  throw new Error('STORE_PORT must be a loopback TCP port');
}

// Fixed read-only fixtures: production tickets belong in the shared database.
const tickets = new Map([
  ['t-101', { id: 't-101', ownerId: 'u-1', title: 'Reset password', status: 'open' }],
  ['t-202', { id: 't-202', ownerId: 'u-2', title: 'Update address', status: 'resolved' }],
]);
async function readSession(token) {
  const result = await fetch(`http://127.0.0.1:${storePort}/session`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(500),
    redirect: 'error',
  });
  if (result.status === 404) return null;
  if (result.status !== 200) throw new Error('session lookup failed');
  const value = await result.json();
  if (!value || typeof value.userId !== 'string') throw new Error('invalid session response');
  return value;
}
const server = createServer(async (request, response) => {
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' });
    response.end(JSON.stringify({ error: 'method not allowed' }));
    return;
  }
  const match = /^\/tickets\/(t-[0-9]+)$/.exec(request.url ?? '');
  if (!match) {
    response.writeHead(404);
    response.end(JSON.stringify({ error: 'not found' }));
    return;
  }
  const result = await resolveTicket({ authorization: request.headers.authorization, ticketId: match[1] }, {
    readSession,
    readTicket: async (ticketId) => tickets.get(ticketId) ?? null,
  });
  response.writeHead(result.status, result.status === 401 ? { 'www-authenticate': 'Bearer' } : {});
  response.end(JSON.stringify(result.status === 200
    ? { ...result.body, replica: label, pid: process.pid }
    : result.body));
});
process.on('message', (message) => {
  if (message?.type === 'stop') server.close(() => process.exit(0));
});
server.listen(0, '127.0.0.1', () => {
  process.send?.({ type: 'ready', port: server.address().port, pid: process.pid });
});
