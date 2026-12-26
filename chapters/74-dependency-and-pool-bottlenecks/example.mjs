import http from 'node:http';
import { createGate, OverloadedError, DependencyWorkError } from './gate.mjs';
import { summarizePressure } from './report.mjs';

const server = http.createServer((_request, response) => {
  setTimeout(() => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{"ticketId":101}');
  }, 45);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/ticket`;
  const gate = createGate({ maxActive: 2, maxQueued: 2 });
  const tasks = Array.from({ length: 6 }, () => gate.run(async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.status;
  }).then(result => ({ outcome: 'ok', queueMs: result.queueMs,
    serviceMs: result.serviceMs }), error => ({ outcome:
    error instanceof OverloadedError ? 'overloaded' : 'failed',
    ...(error instanceof DependencyWorkError ? { queueMs: error.queueMs, serviceMs: error.serviceMs } : {}) })));
  console.log('Immediately after admission:', JSON.stringify(gate.snapshot()));
  const report = summarizePressure(await Promise.all(tasks));
  console.log('Observed outcomes:', JSON.stringify(report));
  console.log('The measured timings vary; they are not a capacity benchmark.');
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
