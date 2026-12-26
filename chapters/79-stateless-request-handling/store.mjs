import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

// A separate in-memory process is a shared dependency *for this local demo*.
// It is NOT a durable/session-store deployment.
const sessions = new Map();
const hash = (token) => createHash('sha256').update(token).digest('hex');
const server = createServer((request, response) => {
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  if (request.method !== 'GET' || request.url !== '/session') {
    response.writeHead(404);
    response.end(JSON.stringify({ error: 'not found' }));
    return;
  }
  const bearer = /^Bearer ([A-Za-z0-9_-]{24,128})$/.exec(request.headers.authorization ?? '');
  const userId = bearer ? sessions.get(hash(bearer[1])) : null;
  response.writeHead(userId ? 200 : 404);
  response.end(JSON.stringify(userId ? { userId } : { error: 'session absent' }));
});
process.on('message', (message) => {
  if (message?.type === 'seed' && typeof message.token === 'string' &&
      /^[A-Za-z0-9_-]{24,128}$/.test(message.token) &&
      typeof message.userId === 'string' && message.userId.length > 0) {
    sessions.set(hash(message.token), message.userId);
    process.send?.({ type: 'seeded', requestId: message.requestId });
  }
  if (message?.type === 'stop') server.close(() => process.exit(0));
});
server.listen(0, '127.0.0.1', () => {
  process.send?.({ type: 'ready', port: server.address().port, pid: process.pid });
});
