import { createServer } from 'node:http';

export function planRoute({ method, target }) {
  // TODO: parse the target, find the route and plan an HTTP response.
  return {
    status: 501,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ error: 'not implemented', method, target }),
  };
}

export function createRouterServer() {
  // TODO: adapt planRoute to an IncomingMessage and ServerResponse.
  return createServer((request, response) => {
    response.writeHead(501);
    response.end('not implemented');
  });
}
