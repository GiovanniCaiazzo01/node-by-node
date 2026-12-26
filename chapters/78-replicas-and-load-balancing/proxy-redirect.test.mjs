import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { startProxy } from './proxy.mjs';

async function listen(handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: server.address().port,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}

async function exerciseRedirect(targetPath) {
  let unexpectedRequests = 0;
  const other = await listen((_request, response) => {
    unexpectedRequests++;
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ replica: 'wrong-service', ready: true }));
  });
  let backend;
  let proxy;
  try {
    backend = await listen((request, response) => {
      if (request.url === targetPath) {
        response.writeHead(302, { location: `http://127.0.0.1:${other.port}/unexpected` });
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(request.url === '/ready' ? { ready: true } : { replica: 'alpha' }));
    });
    proxy = await startProxy([{ id: 'alpha', port: backend.port }]);
    const response = await fetch(`http://127.0.0.1:${proxy.port}/tickets`);
    return { status: response.status, body: await response.json(), unexpectedRequests };
  } finally {
    if (proxy) await proxy.close();
    if (backend) await backend.close();
    await other.close();
  }
}

test('redirected readiness cannot mark a different service ready', async () => {
  const outcome = await exerciseRedirect('/ready');
  assert.equal(outcome.status, 503);
  assert.equal(outcome.body.error, 'no ready replicas');
  assert.equal(outcome.unexpectedRequests, 0);
});

test('redirected ticket request does not leave the selected backend', async () => {
  const outcome = await exerciseRedirect('/tickets');
  assert.equal(outcome.status, 502);
  assert.equal(outcome.body.error, 'selected replica failed');
  assert.equal(outcome.unexpectedRequests, 0);
});

test('healthy replica still answers directly without redirects', async () => {
  const outcome = await exerciseRedirect(null);
  assert.equal(outcome.status, 200);
  assert.equal(outcome.body.replica, 'alpha');
  assert.equal(outcome.unexpectedRequests, 0);
});
