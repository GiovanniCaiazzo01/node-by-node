import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { startChild, stopChild } from './lifecycle.mjs';

const bearer = `Bearer ${'a'.repeat(32)}`;

async function listen(handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}
async function close(server) {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}
async function getTicket(port, authorization = bearer) {
  const response = await fetch(`http://127.0.0.1:${port}/tickets/t-101`, {
    headers: { authorization }, signal: AbortSignal.timeout(1500),
  });
  return { status: response.status, body: await response.json() };
}

test('different-origin session redirect cannot supply a trusted identity', async () => {
  let target, source, replica;
  let redirectedRequests = 0;
  try {
    target = await listen((_request, response) => {
      redirectedRequests++;
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ userId: 'u-1' }));
    });
    source = await listen((_request, response) => {
      response.writeHead(302, { location: `http://127.0.0.1:${target.address().port}/session` });
      response.end();
    });
    replica = await startChild('replica.mjs', { STORE_PORT: String(source.address().port) });
    const response = await getTicket(replica.port);
    assert.deepEqual(response, { status: 503, body: { error: 'session service unavailable' } });
    assert.equal(redirectedRequests, 0, 'identity must not be resolved by a different destination');
  } finally {
    await stopChild(replica);
    await close(source);
    await close(target);
  }
});

test('same-origin path redirect cannot replace the session endpoint', async () => {
  let store, replica;
  let followedRequests = 0;
  try {
    store = await listen((req, res) => {
      if (req.url === '/session') {
        res.writeHead(302, { location: '/wrong-endpoint' });
        res.end();
      } else {
        followedRequests++;
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ userId: 'u-1' }));
      }
    });
    replica = await startChild('replica.mjs', { STORE_PORT: String(store.address().port) });
    assert.equal((await getTicket(replica.port)).status, 503);
    assert.equal(followedRequests, 0);
  } finally {
    await stopChild(replica);
    await close(store);
  }
});

test('direct session successes and unknown sessions retain 200 and 401', async () => {
  let store, replica;
  try {
    store = await listen((req, res) => {
      if (req.url === '/session' && req.headers.authorization === bearer) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ userId: 'u-1' }));
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    replica = await startChild('replica.mjs', { STORE_PORT: String(store.address().port) });
    assert.equal((await getTicket(replica.port)).status, 200);
    assert.deepEqual(await getTicket(replica.port, `Bearer ${'b'.repeat(32)}`),
      { status: 401, body: { error: 'authentication required' } });
  } finally {
    await stopChild(replica);
    await close(store);
  }
});
