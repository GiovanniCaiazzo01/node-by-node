import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import { createTraceRecorder } from './trace.mjs';
import { createRequestMetrics } from './solution.mjs';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return `http://127.0.0.1:${server.address().port}`;
}
async function stop(server) {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

export async function runHttpDemo({ extraPath = null, lookupOffline = false } = {}) {
  if (extraPath !== null && (typeof extraPath !== 'string' || !extraPath.startsWith('/'))) {
    throw new TypeError('extraPath must be an absolute path or null');
  }
  if (typeof lookupOffline !== 'boolean') throw new TypeError('lookupOffline must be boolean');
  const spans = [];
  const apiTrace = createTraceRecorder({ write: span => spans.push({ service: 'api', ...span }) });
  const dbTrace = createTraceRecorder({ write: span => spans.push({ service: 'lookup', ...span }) });
  const metrics = createRequestMetrics();
  const lookup = createServer((req, res) => {
    void dbTrace.runSpan('lookup.ticket', async () => {
      // This is a second HTTP server, not a real database or separate process.
      await new Promise(resolve => setTimeout(resolve, 2));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"found":true}');
    }, { incomingTraceparent: req.headers.traceparent }).catch(() => {
      res.writeHead(500);
      res.end('failed');
    });
  });
  let api;
  try {
    const lookupUrl = await listen(lookup);
    // An optional fault drill: stop the real loopback dependency before any API calls.
    if (lookupOffline) await stop(lookup);
    api = createServer((req, res) => {
      const started = performance.now();
      // Public ingress: start a fresh root even if the caller supplies traceparent.
      void apiTrace.runSpan('api.ticket', async () => {
        let statusCode = 200;
        try {
          if (req.method !== 'GET' || !/^\/tickets\/[1-9][0-9]*$/.test(req.url ?? '')) {
            statusCode = 404;
            res.writeHead(statusCode);
            res.end('Not found');
            return;
          }
          const response = await fetch(lookupUrl, {
            headers: { traceparent: apiTrace.currentTraceparent() },
            signal: AbortSignal.timeout(1500)
          });
          if (!response.ok) throw new Error('lookup unavailable');
          statusCode = 200;
          res.writeHead(statusCode, { 'content-type': 'application/json' });
          res.end('{"ticketFound":true}');
        } catch (error) {
          statusCode = 502;
          res.writeHead(statusCode);
          res.end('Bad Gateway');
          // We handled the client response, not the downstream failure.
          // Re-throw so the surrounding span records an unsuccessful operation.
          throw error;
        } finally {
          metrics.record({ method: req.method, path: req.url ?? '', statusCode, durationMs: performance.now() - started });
        }
      }, { incomingTraceparent: null }).catch(() => {
        // A 502 has already been sent for a failed lookup. Do not write twice.
        if (res.writableEnded) return;
        if (!res.headersSent) res.writeHead(500);
        res.end('Internal Server Error');
      });
    });
    const apiUrl = await listen(api);
    const responses = await Promise.all([
      fetch(`${apiUrl}/tickets/1`),
      fetch(`${apiUrl}/tickets/2`),
      fetch(`${apiUrl}/not-found`),
      ...(extraPath === null ? [] : [fetch(`${apiUrl}${extraPath}`)])
    ]);
    await Promise.all(responses.map(res => res.text()));
    return { spans, metrics: metrics.snapshot(), statuses: responses.map(r => r.status) };
  } finally {
    if (api?.listening) await stop(api);
    if (lookup.listening) await stop(lookup);
  }
}
