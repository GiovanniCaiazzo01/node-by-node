import { createServer } from 'node:http';
import { OverloadedError } from './pool.mjs';

function json(response, status, payload) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(payload));
}

export function createReportServer(pool) {
  const server = createServer(async (request, response) => {
    // Parsing an untrusted HTTP request target can throw. Reply with 400
    // instead of leaving a rejected async request handler to crash Node.
    let url;
    try { url = new URL(request.url, 'http://localhost'); }
    catch { return json(response, 400, { error: 'invalid_request_target' }); }
    if (request.method !== 'GET') return json(response, 405, { error: 'method_not_allowed' });
    if (url.pathname === '/health') return json(response, 200, { ok: true });
    if (url.pathname !== '/reports') return json(response, 404, { error: 'not_found' });
    const raw = url.searchParams.get('limit');
    const limit = raw !== null && /^\d+$/.test(raw) ? Number(raw) : NaN;
    try {
      const count = await pool.submit(limit);
      json(response, 200, { limit, count });
    } catch (error) {
      if (error instanceof RangeError) return json(response, 400, { error: 'invalid_limit' });
      if (error instanceof OverloadedError) {
        response.setHeader('retry-after', '1'); // Example policy, not a capacity prediction.
        return json(response, 503, { error: 'overloaded' });
      }
      json(response, 503, { error: 'worker_unavailable' });
    }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  return server;
}
