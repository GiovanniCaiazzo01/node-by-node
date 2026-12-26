import { once } from 'node:events';
import { createCorrelation } from './correlation.mjs';
import { createDeskServer } from './http-demo.mjs';

const lines = [];
const tracer = createCorrelation({ write: (line) => lines.push(JSON.parse(line)) });
const server = createDeskServer(tracer);
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const [a, b] = await Promise.all([
    fetch(`${base}/tickets/1`, { headers: { 'x-request-id': 'untrusted-client-value', authorization: 'Bearer example-secret' } }),
    fetch(`${base}/tickets/2`)
  ]);
  const ids = [a.headers.get('x-request-id'), b.headers.get('x-request-id')];
  const first = lines.filter((entry) => entry.reqId === ids[0]);
  const second = lines.filter((entry) => entry.reqId === ids[1]);
  console.log(`responses: ${a.status}, ${b.status}`);
  console.log(`unique server IDs: ${new Set(ids).size}`);
  console.log(`events per request: ${first.length}, ${second.length}`);
  console.log(`caller-supplied ID accepted: ${ids.includes('untrusted-client-value')}`);
  console.log(`secret present in logs: ${JSON.stringify(lines).includes('example-secret')}`);
} finally {
  server.close();
  await once(server, 'close');
}
