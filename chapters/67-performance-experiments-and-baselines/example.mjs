import { createServer } from 'node:http';
import { once } from 'node:events';
import { runBatch } from './load.mjs';
import { summarizeMeasured } from './baseline.mjs';

// A disposable stand-in for GET /tickets?status=open; no real database is measured.
const server = createServer((request, response) => {
  if (request.method !== 'GET' || request.url !== '/tickets?status=open') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify({ tickets: [{ id: 42, status: 'open' }] }));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');

try {
  const url = `http://127.0.0.1:${server.address().port}/tickets?status=open`;
  const settings = { url, concurrency: 4, timeoutMs: 1000 };
  const warmup = await runBatch({ ...settings, count: 20 });
  const run = await runBatch({ ...settings, count: 100 });
  const report = summarizeMeasured(run.samples, run.elapsedMs);
  console.log('Workload: GET /tickets?status=open, 4 closed-loop clients');
  console.log(`Warm-up: ${warmup.samples.length} attempts excluded`);
  console.log(`Measured: ${report.attempts} attempts, ${report.failures} failures`);
  console.log(`Observed: ${report.requestsPerSecond.toFixed(1)} requests/s, p50 ${report.p50Ms?.toFixed(2) ?? 'n/a'} ms, p95 ${report.p95Ms?.toFixed(2) ?? 'n/a'} ms`);
  console.log('Values vary; this is not a production baseline.');
} finally {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
