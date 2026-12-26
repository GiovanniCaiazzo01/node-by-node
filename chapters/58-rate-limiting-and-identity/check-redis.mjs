import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createRedisCounter } from './redis-counter.mjs';
import { decide, selectIdentity } from './limiter.mjs';

const LOCAL_URL = 'redis://127.0.0.1:16379';
class SetupError extends Error {}
if (process.argv.length !== 2 ||
    (process.env.REDIS_URL !== undefined && process.env.REDIS_URL !== LOCAL_URL)) {
  console.error('SETUP: no arguments; only the dedicated Chapter 56 loopback Redis endpoint is permitted');
  process.exit(2);
}

// Each run owns only these unpredictable keys. Never scan or flush a Redis database.
const namespace = randomBytes(16).toString('hex');
const identities = ['user:7', 'user:8', 'user:9', 'user:10', 'ip:192.0.2.10'];
const keys = identities.map(identity => `desk:ch58:${namespace}:${identity}`);
const clients = [];
let ownsKeys = false;
let verified = false;

try {
  let createClient;
  try { ({ createClient } = await import('redis')); }
  catch { throw new SetupError('install redis@6.3.1 before the live check'); }
  for (let i = 0; i < 2; i += 1) {
    const client = createClient({
      url: LOCAL_URL,
      socket: { connectTimeout: 2_000, socketTimeout: 5_000, reconnectStrategy: false },
    });
    client.on('error', () => {}); // The top-level check reports a bounded failure.
    clients.push(client);
  }
  try {
    await Promise.all(clients.map(client => client.connect()));
  } catch {
    throw new SetupError('start the disposable Chapter 56 Redis on 127.0.0.1:16379');
  }

  if (!clients.every(client => client.isReady)) {
    throw new SetupError('both Redis clients must be ready');
  }
  const [first, second] = clients;
  // A collision must never allow this exercise to delete pre-existing data.
  for (const key of keys) assert.equal(await first.exists(key), 0, 'fresh namespace must be empty');
  ownsKeys = true;

  const a = createRedisCounter(first, namespace);
  const b = createRedisCounter(second, namespace);
  const options = counter => ({ counter, identity: 'user:7', limit: 3, windowSeconds: 20 });
  assert.deepEqual(await decide(options(a)), { status: 200, remaining: 2, retryAfter: null });
  assert.deepEqual(await decide(options(b)), { status: 200, remaining: 1, retryAfter: null });
  assert.deepEqual(await decide(options(a)), { status: 200, remaining: 0, retryAfter: null });
  const blocked = await decide(options(b));
  assert.equal(blocked.status, 429, 'the fourth attempt must be rejected across connections');
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfter >= 1 && blocked.retryAfter <= 20);
  assert.equal((await decide({ counter: b, identity: 'user:8', windowSeconds: 20 })).status, 200);

  const peer = selectIdentity({ remoteAddress: '192.0.2.10', headers: { 'x-forwarded-for': '203.0.113.44' } });
  assert.equal(peer, 'ip:192.0.2.10', 'a forged forwarding header must not select a new identity');
  assert.equal((await decide({ counter: a, identity: peer, windowSeconds: 20 })).status, 200);

  // Different TCP clients submit EVAL concurrently. Each receives a distinct count.
  const counts = await Promise.all(Array.from({ length: 12 }, (_, index) =>
    (index % 2 ? b : a).consume('user:9', 20).then(result => result.count)));
  assert.deepEqual(counts.sort((x, y) => x - y), Array.from({ length: 12 }, (_, i) => i + 1));
  const ttl = await first.ttl(keys[2]);
  assert.ok(ttl >= 1 && ttl <= 20, 'the atomic counter must have a finite expiry');

  const expiring = await a.consume('user:10', 2);
  assert.equal(expiring.count, 1);
  const deadline = Date.now() + 6000;
  while (await first.exists(keys[3])) {
    if (Date.now() > deadline) throw new Error('the two-second window did not expire');
    await sleep(100);
  }
  assert.equal((await b.consume('user:10', 2)).count, 1, 'the expired counter must restart at one');

  await assert.rejects(a.consume('ip:not-an-address', 20), TypeError);
  // Closing a client is a transport-failure drill, not a claim of a real Redis outage.
  await first.close();
  await assert.rejects(decide(options(a)), 'a failed counter must not become an allow decision');
  verified = true;
} catch (error) {
  const setup = error instanceof SetupError;
  console.error(`${setup ? 'SETUP' : 'FAIL'}: ${error.message}`);
  process.exitCode = setup ? 2 : 1;
} finally {
  try {
    if (ownsKeys) {
      const cleaner = clients.find(client => client.isReady);
      if (!cleaner) throw new Error('no connected client available for cleanup');
      for (const key of keys) await cleaner.del(key);
      for (const key of keys) assert.equal(await cleaner.exists(key), 0, 'run-scoped key cleanup');
    }
  } catch {
    console.error('FAIL: isolated Redis key cleanup could not be confirmed');
    process.exitCode = 1;
    verified = false;
  } finally {
    for (const client of clients) {
      try { if (client.isOpen) await client.close(); }
      catch { console.error('FAIL: Redis client close failed'); process.exitCode = 1; verified = false; }
    }
  }
}

if (verified && process.exitCode === undefined) {
  console.log('PASS: real Redis EVAL counts, two clients, 429, identity isolation, TTL, failure and cleanup');
} else if (process.exitCode === undefined) {
  console.error('FAIL: the live Redis checks did not complete');
  process.exitCode = 1;
}
