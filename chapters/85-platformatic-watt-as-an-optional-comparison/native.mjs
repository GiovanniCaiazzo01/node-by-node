import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { ticket, health } from './domain.mjs';

export function createNativeServer() {
  return createServer((request, response) => {
    const route = request.url?.split('?')[0];
    const status = request.method !== 'GET' ? 405 : route === '/tickets/101' || route === '/health' ? 200 : 404;
    const body = status !== 200 ? { error: status === 405 ? 'method_not_allowed' : 'not_found' } : route === '/health' ? health() : ticket();
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3041);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('PORT must be 1..65535');
  const server = createNativeServer();
  server.listen(port, '127.0.0.1', () => console.log(`Native listening on http://127.0.0.1:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
}
