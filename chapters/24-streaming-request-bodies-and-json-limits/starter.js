import { createServer } from 'node:http';
import { planRoute } from '../23-url-parsing-and-routing/router.js';

export const MAX_BODY_BYTES = 256;

export function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  // TODO: read Buffer chunks, reject oversized/incomplete/invalid JSON bodies,
  // and stop listening once the Promise settles.
  return Promise.resolve({});
}

export function createBodyServer() {
  return createServer((request, response) => {
    const plan = planRoute({ method: request.method, target: request.url });
    response.writeHead(plan.status, plan.headers);
    response.end(plan.body);
  });
}
