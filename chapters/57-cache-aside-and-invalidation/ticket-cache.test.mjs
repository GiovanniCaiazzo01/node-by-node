import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryCache } from './memory-cache.mjs';
import { createCachedReader, cacheKey } from './ticket-cache.mjs';
import { createTicketStore } from './ticket-store.mjs';

const ticket = { id: 12, ownerId: 7, title: 'Login issue', description: 'Cannot sign in', status: 'open', internalNote: 'private' };
const owner = { id: 7, role: 'user' };
function fixture(now) {
  const repo = createTicketStore([ticket]);
  const cache = createMemoryCache({ now });
  const reader = createCachedReader({ repository: repo, cache, namespace: 'test' });
  return { repo, cache, reader };
}

test('a miss loads the owner row; the next read hits a redacted cache copy', async () => {
  const { repo, reader, cache } = fixture();
  assert.equal((await reader.read(owner, 12)).source, 'database');
  const hit = await reader.read(owner, 12);
  assert.equal(hit.source, 'cache');
  assert.deepEqual(hit.ticket, { id: 12, title: 'Login issue', description: 'Cannot sign in', status: 'open' });
  assert.equal(repo.readCount(), 1);
  assert.deepEqual(reader.metrics(), { hits: 1, misses: 1, dbReads: 1, cacheErrors: 0 });
  assert.equal((await cache.get(cacheKey(7, 12, 'test'))).includes('private'), false);
});

test('keys separate owners; invalid principals cannot read a warm cache', async () => {
  const { reader } = fixture();
  await reader.read(owner, 12);
  assert.equal((await reader.read({ id: 8, role: 'user' }, 12)).kind, 'not_found');
  assert.equal((await reader.read({ id: 7, role: 'intruder' }, 12)).kind, 'unauthenticated');
  assert.equal((await reader.read(null, 12)).kind, 'unauthenticated');
  assert.equal((await reader.read(owner, -1)).kind, 'invalid');
  assert.notEqual(cacheKey(7, 12), cacheKey(8, 12));
});

test('TTL eventually forces a new repository read (no sleeping required)', async () => {
  let ms = 1000;
  const { repo, reader } = fixture(() => ms);
  await reader.read(owner, 12);
  ms += 30_001;
  assert.equal((await reader.read(owner, 12)).source, 'database');
  assert.equal(repo.readCount(), 2);
});

test('a cache outage falls back to the repository, not to fake authorization', async () => {
  const repo = createTicketStore([ticket]);
  const cache = { async get() { throw new Error('offline'); }, async set() { throw new Error('offline'); } };
  const reader = createCachedReader({ repository: repo, cache });
  assert.equal((await reader.read(owner, 12)).kind, 'ok');
  assert.equal((await reader.read({ id: 8, role: 'user' }, 12)).kind, 'not_found');
  assert.deepEqual(reader.metrics(), { hits: 0, misses: 2, dbReads: 2, cacheErrors: 3 });
});

test('missing records are not cached and malformed cached JSON is not trusted', async () => {
  const { repo, reader, cache } = fixture();
  assert.equal((await reader.read(owner, 99)).kind, 'not_found');
  await cache.set(cacheKey(7, 12, 'test'), '{broken', 30);
  assert.equal((await reader.read(owner, 12)).source, 'database');
  assert.equal(repo.readCount(), 2);
});

test('database exceptions propagate; cache failures are not a database success', async () => {
  const reader = createCachedReader({
    repository: { async findOwned() { throw new Error('database unavailable'); } },
    cache: createMemoryCache(),
  });
  await assert.rejects(reader.read(owner, 12), /database unavailable/);
});

test('a delayed miss can repopulate a stale value after successful invalidation', async () => {
  const cache = createMemoryCache();
  const repo = createTicketStore([ticket]);
  let release;
  const proceed = new Promise((resolve) => { release = resolve; });
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  const delayedRepository = {
    async findOwned(id, ownerId) {
      const snapshot = await repo.findOwned(id, ownerId);
      entered();
      await proceed;
      return snapshot;
    },
  };
  const reader = createCachedReader({ repository: delayedRepository, cache, namespace: 'race' });
  const pendingRead = reader.read(owner, 12);
  await started; // The read captured old data, but has not populated the cache yet.
  await repo.editOwned(12, 7, { title: 'New title' });
  await cache.del(cacheKey(7, 12, 'race')); // Correct ordering alone is insufficient.
  release();
  assert.equal((await pendingRead).ticket.title, 'Login issue');
  assert.equal((await reader.read(owner, 12)).ticket.title, 'Login issue');
  assert.equal(repo.snapshot(12).title, 'New title');
});
