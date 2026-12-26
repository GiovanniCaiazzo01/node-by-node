import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createMemoryCache } from './memory-cache.mjs';
import { createCachedReader, cacheKey } from './ticket-cache.mjs';
import { createTicketStore } from './ticket-store.mjs';

const candidate = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-z0-9-]+\.mjs$/.test(candidate) || candidate === 'check.mjs') {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}

try {
  const { updateTitle } = await import(pathToFileURL(resolve(candidate)).href);
  assert.equal(typeof updateTitle, 'function', 'candidate exports updateTitle');
  const owner = { id: 7, role: 'user' };
  const other = { id: 8, role: 'user' };
  const ticket = { id: 12, ownerId: 7, title: 'Original title', description: 'Cannot sign in', status: 'open' };
  const repo = createTicketStore([ticket]);
  const cache = createMemoryCache();
  const reader = createCachedReader({ repository: repo, cache, namespace: 'lab' });
  const ownerKey = cacheKey(owner.id, ticket.id, 'lab');
  const otherKey = cacheKey(other.id, ticket.id, 'lab');
  const edits = [];
  const deletions = [];
  const repository = {
    ...repo,
    async editOwned(id, ownerId, fields) {
      const row = await repo.editOwned(id, ownerId, fields);
      edits.push({ id, ownerId, fields });
      return row;
    },
  };
  const observedCache = {
    ...cache,
    async del(key) {
      deletions.push({ key, completedEdits: edits.length });
      return cache.del(key);
    },
  };
  const run = changes => updateTitle({
    repository, cache: observedCache, namespace: 'lab', principal: owner, id: 12, title: 'Updated title', ...changes,
  });

  await reader.read(owner, 12); // Warm the cache before writing.
  await cache.set(otherKey, 'other-owner-sentinel', 60);
  const result = await run();
  assert.deepEqual(result, { kind: 'ok', ticket: { id: 12, title: 'Updated title' }, cacheInvalidated: true },
    'report the saved ticket and successful invalidation');
  assert.equal((await reader.read(owner, 12)).ticket.title, 'Updated title', 'subsequent read sees the new value');
  assert.deepEqual(edits, [{ id: 12, ownerId: 7, fields: { title: 'Updated title' } }], 'update the owner-scoped ticket once');
  assert.deepEqual(deletions, [{ key: ownerKey, completedEdits: 1 }], 'delete only the owner key after the write completes');

  const ownerEntry = await cache.get(ownerKey);
  const denied = await run({ principal: other, title: 'Forbidden title' });
  assert.deepEqual(denied, { kind: 'not_found' }, 'cross-owner update denied');
  assert.equal(repo.snapshot(12).title, 'Updated title', 'denied update leaves primary unchanged');
  assert.equal(deletions.length, 1, 'denied write does not invalidate either cache entry');
  assert.equal(await cache.get(ownerKey), ownerEntry, 'denied write keeps the owner entry');
  assert.equal(await cache.get(otherKey), 'other-owner-sentinel', 'unrelated owner key remains');

  const editCount = edits.length;
  for (const [label, changes] of [
    ['missing principal', { principal: null }], ['malformed principal', { principal: { id: '7', role: 'user' } }],
    ['invalid ticket ID', { id: 0 }], ['invalid title', { title: '   ' }],
  ]) {
    const rejected = await Promise.resolve().then(() => run(changes)).catch(error => error);
    assert.ok(rejected instanceof Error || (typeof rejected?.kind === 'string' && rejected.kind !== 'ok'), `reject ${label}`);
    assert.equal(edits.length, editCount, `reject ${label} before attempting an edit`);
    assert.equal(deletions.length, 1, `reject ${label} before invalidating`);
  }

  await cache.del(ownerKey);
  const missing = await run({ title: 'Title with no cache entry' });
  assert.deepEqual(missing, { kind: 'ok', ticket: { id: 12, title: 'Title with no cache entry' }, cacheInvalidated: true },
    'deleting an absent key still succeeds');

  // A failed invalidation must not pretend the already completed database write rolled back.
  const brokenCache = { async del() { throw new Error('Redis unavailable'); } };
  const changed = await run({ cache: brokenCache, title: 'Final title' });
  assert.deepEqual(changed, { kind: 'ok', ticket: { id: 12, title: 'Final title' }, cacheInvalidated: false },
    'report the saved ticket and failed invalidation');
  assert.equal(repo.snapshot(12).title, 'Final title');
  console.log('PASS: authorized update, scoped invalidation, denial and cache failure');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
