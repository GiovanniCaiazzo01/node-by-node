import { createServer } from 'node:http';
import { once } from 'node:events';
import { loadTicketView as before } from './baseline.mjs';
import { loadTicketView as after } from './solution.mjs';

function send(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(value));
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function close(server) {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

// All traffic remains on loopback. The dependency is a timer, not PostgreSQL.
export async function startScenario({ delayMs = 30 } = {}) {
  if (!Number.isSafeInteger(delayMs) || delayMs < 1 || delayMs > 200) {
    throw new RangeError('delayMs must be an integer from 1 to 200');
  }
  let active = 0;
  let peak = 0;
  let calls = 0;
  const dependency = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET' || !['/ticket/101', '/activity/101'].includes(url.pathname)) {
      send(res, 404, { error: 'not_found' });
      return;
    }
    active++;
    calls++;
    peak = Math.max(peak, active);
    setTimeout(() => {
      active--;
      if (url.pathname === '/activity/101' && url.searchParams.get('fail') === '1') {
        send(res, 503, { error: 'unavailable' });
      } else if (url.pathname === '/ticket/101') {
        send(res, 200, { id: 101, title: 'Cannot log in' });
      } else {
        send(res, 200, { commentCount: 3 });
      }
    }, delayMs);
  });
  const depUrl = await listen(dependency);
  async function read(path) {
    const response = await fetch(`${depUrl}${path}`, { signal: AbortSignal.timeout(1000) });
    if (!response.ok) throw new Error(`Dependency HTTP ${response.status}`);
    return response.json();
  }
  const api = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET' || url.pathname !== '/tickets/101/view') {
      send(res, 404, { error: 'not_found' });
      return;
    }
    const mode = url.searchParams.get('mode');
    if (!['before', 'after'].includes(mode)) {
      send(res, 400, { error: 'invalid_mode' });
      return;
    }
    const fail = url.searchParams.get('fail') === '1';
    const loaders = {
      loadTicket: id => read(`/ticket/${id}`),
      loadActivity: id => read(`/activity/${id}${fail ? '?fail=1' : ''}`),
    };
    try {
      const view = await (mode === 'before' ? before : after)(101, loaders);
      send(res, 200, view);
    } catch {
      // Do not leak downstream details into the public HTTP response.
      send(res, 502, { error: 'dependency_failed' });
    }
  });
  let apiUrl;
  try {
    apiUrl = await listen(api);
  } catch (error) {
    await close(dependency);
    throw error;
  }
  return {
    apiUrl,
    snapshot: () => ({ calls, peakConcurrent: peak, active }),
    reset: () => { if (active !== 0) throw new Error('Cannot reset while dependency is busy'); calls = 0; peak = 0; },
    close: async () => { await close(api); await close(dependency); },
  };
}
