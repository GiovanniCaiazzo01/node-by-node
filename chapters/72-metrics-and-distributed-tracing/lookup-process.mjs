import { createServer } from 'node:http';
import { createTraceRecorder } from './trace.mjs';

// This module runs in a distinct OS process, with its own async context.
const tracer = createTraceRecorder({
  write: span => process.send?.({ type: 'span', service: 'lookup', pid: process.pid, span })
});
const server = createServer((request, response) => {
  if (request.method !== 'GET' || request.url !== '/lookup') {
    response.writeHead(404).end();
    return;
  }
  void tracer.runSpan('lookup.ticket', async () => {
    await new Promise(resolve => setTimeout(resolve, 5));
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{"found":true}');
  }, { incomingTraceparent: request.headers.traceparent }).catch(() => {
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
});
server.listen(0, '127.0.0.1', () => {
  process.send?.({ type: 'ready', port: server.address().port, pid: process.pid });
});
process.on('message', message => {
  if (message?.type === 'stop') server.close(() => process.disconnect?.());
});
process.on('disconnect', () => server.close());
