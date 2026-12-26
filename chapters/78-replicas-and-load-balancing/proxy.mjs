import { createServer } from 'node:http';
import { chooseReadyReplica } from './routing.mjs';

const MAX_TICKET_RESPONSE_BYTES = 8_192;

async function readTicketBody(body) {
  if (!body) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for await (const chunk of body) {
    bytes += chunk.byteLength;
    if (bytes > MAX_TICKET_RESPONSE_BYTES) throw new Error('ticket response too large');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

// A teaching reverse proxy: GET-only, fixed loopback backends, no request bodies.
// Every request probes readiness. A real proxy uses cached health state and other safeguards.
export async function startProxy(replicas) {
  if (!Array.isArray(replicas) || replicas.length < 1 || Array.from(replicas).some(
    (replica) => !replica || typeof replica.id !== 'string' || !Number.isInteger(replica.port) || replica.port < 1 || replica.port > 65535,
  )) {
    throw new TypeError('Expected at least one local replica with an id and TCP port');
  }
  let cursor = 0;
  const server = createServer(async (request, response) => {
    response.setHeader('content-type', 'application/json; charset=utf-8');
    response.setHeader('cache-control', 'no-store');
    if (request.method !== 'GET') {
      response.writeHead(405, { allow: 'GET' });
      response.end(JSON.stringify({ error: 'method not allowed' }));
      return;
    }
    if (request.url !== '/tickets') {
      response.writeHead(404);
      response.end(JSON.stringify({ error: 'not found' }));
      return;
    }

    // A failed readiness request excludes a backend from *this* selection.
    const current = await Promise.all(replicas.map(async (replica) => {
      try {
        const result = await fetch(`http://127.0.0.1:${replica.port}/ready`, {
          // A redirect can leave this replica and must not count as readiness.
          redirect: 'error',
          signal: AbortSignal.timeout(400),
        });
        await result.body?.cancel(); // This health check only uses the HTTP status.
        return { ...replica, ready: result.status === 200 };
      } catch {
        return { ...replica, ready: false };
      }
    }));
    const choice = chooseReadyReplica(current, cursor);
    if (!choice.replica) {
      response.writeHead(503);
      response.end(JSON.stringify({ error: 'no ready replicas' }));
      return;
    }
    cursor = choice.nextCursor;
    try {
      const upstream = await fetch(`http://127.0.0.1:${choice.replica.port}/tickets`, {
        // Do not follow a backend-controlled Location to another service.
        redirect: 'error',
        signal: AbortSignal.timeout(900),
      });
      const body = await readTicketBody(upstream.body);
      response.writeHead(upstream.status);
      response.end(body);
    } catch {
      // A replica can disappear after the readiness probe. No automatic replay.
      response.writeHead(502);
      response.end(JSON.stringify({ error: 'selected replica failed' }));
    }
  });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    server.close();
    throw error;
  }
  return {
    port: server.address().port,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}
