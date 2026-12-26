import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { createCachedReader, cacheKey } from './ticket-cache.mjs';
import { createTicketStore } from './ticket-store.mjs';
import { assertLocalRedisUrl, connectLocalRedis, createRedisCache, newRunNamespace } from './redis-cache.mjs';

class SetupError extends Error {}

const file = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-z0-9-]+\.mjs$/.test(file) || file === 'check-redis.mjs') {
  console.error('Usage: node check-redis.mjs ./my-update.mjs');
  process.exit(2);
}
const candidate = new URL(`./${file}`, import.meta.url);
const answerFile = await stat(candidate).catch(() => null);
if (!answerFile?.isFile()) {
  console.error('SETUP: provide an existing .mjs answer file in this chapter');
  process.exit(2);
}
try {
  assertLocalRedisUrl(process.env.REDIS_URL);
} catch {
  console.error('SETUP: only the dedicated disposable Redis server is allowed');
  process.exit(2);
}

let client;
try {
  client = await connectLocalRedis();
} catch {
  console.error('SETUP: install redis@6.3.1 and start the Chapter 56 disposable Redis service');
  process.exit(2);
}

const namespace = newRunNamespace();
const owner = { id: 7, role: 'user' };
const other = { id: 8, role: 'user' };
const ticketId = 12;
const key = cacheKey(owner.id, ticketId, namespace);
const otherKey = cacheKey(other.id, ticketId, namespace);
let ownsKeys = false;
try {
  const { updateTitle } = await import(candidate.href);
  assert.equal(typeof updateTitle, 'function', 'candidate exports updateTitle');
  // The UUID-scoped keys must be absent before this checker can own and remove them.
  if (await client.exists(key) || await client.exists(otherKey)) {
    throw new SetupError('the generated Redis keys already exist');
  }
  ownsKeys = true;
  const cache = createRedisCache({ client, namespace });
  const repository = createTicketStore([
    { id: 12, ownerId: 7, title: 'Original title', description: 'Cannot sign in', status: 'open', internalNote: 'private' },
  ]);
  const reader = createCachedReader({ repository, cache, namespace, ttlSeconds: 30 });
  assert.equal((await reader.read(owner, ticketId)).source, 'database');
  assert.equal((await reader.read(owner, ticketId)).source, 'cache');
  assert.equal(repository.readCount(), 1, 'a cache hit skips the repository');
  const stored = await client.get(key);
  assert.deepEqual(JSON.parse(stored), {
    id: 12, title: 'Original title', description: 'Cannot sign in', status: 'open',
  }, 'only public fields enter Redis');
  const ttl = await client.ttl(key);
  assert.ok(ttl > 0 && ttl <= 30, 'the entry must have a bounded Redis TTL');

  await client.set(otherKey, 'other-owner-sentinel', { EX: 60 });
  const denied = await updateTitle({ repository, cache, namespace, principal: other, id: ticketId, title: 'Forbidden title' });
  assert.equal(denied.kind, 'not_found', 'cross-owner update must be denied');
  assert.equal(repository.snapshot(ticketId).title, 'Original title', 'denial must not change the database model');
  assert.equal(await client.get(key), stored, 'denial must not delete the owner cache');

  const changed = await updateTitle({ repository, cache, namespace, principal: owner, id: ticketId, title: 'Updated title' });
  assert.equal(changed.kind, 'ok', 'owner update succeeds');
  assert.equal(changed.cacheInvalidated, true, 'successful write must invalidate Redis');
  assert.equal(await client.get(key), null, 'successful write must remove the stale Redis entry');
  assert.equal((await reader.read(owner, ticketId)).ticket.title, 'Updated title', 'the next read sees the new title');
  assert.equal(await client.get(otherKey), 'other-owner-sentinel', 'the other owner key remains untouched');
} catch (error) {
  const setup = error instanceof SetupError;
  console.error(`${setup ? 'SETUP' : 'FAIL'}: ${error.message}`);
  process.exitCode = setup ? 2 : 1;
} finally {
  try {
    if (ownsKeys) {
      // Never use FLUSHDB or a wildcard. Delete only our two known UUID-scoped keys.
      await client.del(key);
      await client.del(otherKey);
      assert.equal(await client.exists(key), 0, 'owner key cleanup');
      assert.equal(await client.exists(otherKey), 0, 'other owner key cleanup');
    }
  } catch {
    console.error('FAIL: isolated Redis cleanup could not be verified');
    process.exitCode = 1;
  } finally {
    try { if (client.isOpen) await client.close(); }
    catch { console.error('FAIL: Redis client did not close cleanly'); process.exitCode = 1; }
  }
}

if (!process.exitCode) {
  console.log('PASS: live Redis GET, SET EX, TTL, owner-scoped DEL, negative updates and cleanup');
}
