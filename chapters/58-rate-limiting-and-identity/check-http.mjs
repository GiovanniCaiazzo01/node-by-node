import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import Fastify from 'fastify';
import { createClient } from 'redis';
import { decide, selectIdentity } from './limiter.mjs';
import { createRedisCounter } from './redis-counter.mjs';

const redisUrl = 'redis://127.0.0.1:16379';
if (process.argv.length !== 2 || (process.env.REDIS_URL ?? redisUrl) !== redisUrl) {
  console.error('SETUP: use only the disposable Chapter 56 Redis on 127.0.0.1:16379');
  process.exit(2);
}

const namespace = randomBytes(16).toString('hex');
const proxyAddress = '127.0.0.2';
const forwardedClient = '127.0.0.3';
const claimedAddresses = ['192.0.2.11', '192.0.2.12', '192.0.2.13', '192.0.2.14'];
const keyFor = ip => `desk:ch58:${namespace}:ip:${ip}`;
const keys = ['127.0.0.1', proxyAddress, forwardedClient, ...claimedAddresses].map(keyFor);
const redisOptions = {
  url: redisUrl,
  socket: { connectTimeout: 2_000, socketTimeout: 5_000, reconnectStrategy: false },
};
const client = createClient(redisOptions);
const cleaner = createClient(redisOptions);
client.on('error', () => {}); // The test checks errors through the HTTP status and final assertions.
cleaner.on('error', () => {});
const app = Fastify({ trustProxy: proxyAddress });
let proxy;
let redisReady = false;
let ownsKeys = false;

function get(url, localAddress, claimedAddress) {
  return new Promise((resolve, reject) => {
    const incoming = request(url, { localAddress, headers: { 'x-forwarded-for': claimedAddress } }, response => {
      response.on('error', reject);
      response.resume();
      response.on('end', () => resolve({ status: response.statusCode, retryAfter: response.headers['retry-after'] }));
    });
    incoming.on('error', reject);
    incoming.setTimeout(3000, () => incoming.destroy(new Error('Timed out waiting for the loopback response')));
    incoming.end();
  });
}

async function verifyWindow(url, source) {
  for (const address of claimedAddresses.slice(0, 3)) {
    assert.equal((await get(url, source, address)).status, 200);
  }
  const blocked = await get(url, source, claimedAddresses[3]);
  assert.equal(blocked.status, 429, 'the fourth request must share the same budget');
  assert.match(blocked.retryAfter, /^(?:[1-9]|1[0-9]|20)$/);
}

try {
  await Promise.all([client.connect(), cleaner.connect()]);
  redisReady = true;
  assert.equal(await cleaner.exists(keys), 0, 'fresh namespace must be empty');
  ownsKeys = true;
  const counter = createRedisCounter(client, namespace);
  app.get('/', async (request, reply) => {
    try {
      const identity = selectIdentity({ remoteAddress: request.ip });
      const decision = await decide({ counter, identity });
      if (decision.retryAfter) reply.header('Retry-After', String(decision.retryAfter));
      return reply.code(decision.status).send({ remaining: decision.remaining });
    } catch {
      return reply.code(503).send({ error: 'Rate limit unavailable' });
    }
  });
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  proxy = createServer((incoming, reply) => {
    // The proxy overwrites the client-supplied forwarding header with the socket peer.
    const upstream = request(origin, {
      localAddress: proxyAddress,
      headers: { 'x-forwarded-for': incoming.socket.remoteAddress },
    }, response => {
      reply.writeHead(response.statusCode, response.headers);
      response.on('error', error => reply.destroy(error));
      response.pipe(reply);
    });
    upstream.on('error', () => reply.destroy());
    upstream.setTimeout(3000, () => upstream.destroy());
    upstream.end();
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');

  await verifyWindow(origin, '127.0.0.1');
  await verifyWindow(`http://127.0.0.1:${proxy.address().port}`, forwardedClient);
  assert.equal(await cleaner.get(keyFor('127.0.0.1')), '4', 'a direct caller uses its socket address');
  assert.equal(await cleaner.get(keyFor(forwardedClient)), '4', 'the trusted proxy forwards the actual caller');
  assert.equal(await cleaner.exists([proxyAddress, ...claimedAddresses].map(keyFor)), 0);

  await client.close();
  assert.equal((await get(origin, '127.0.0.1', claimedAddresses[0])).status, 503);
} catch (error) {
  console.error(redisReady
    ? `FAIL: HTTP rate limit: ${error.message}`
    : 'SETUP: start the disposable Chapter 56 Redis on 127.0.0.1:16379');
  process.exitCode = redisReady ? 1 : 2;
} finally {
  if (proxy?.listening) await new Promise(resolve => proxy.close(resolve));
  await app.close();
  try {
    if (ownsKeys) {
      await cleaner.del(keys);
      assert.equal(await cleaner.exists(keys), 0, 'isolated key cleanup');
    }
  } finally {
    for (const connection of [client, cleaner]) {
      if (connection.isOpen) await connection.close();
    }
  }
}
if (!process.exitCode) console.log('PASS: direct and trusted-proxy HTTP limits, Retry-After, Redis failure and cleanup');
