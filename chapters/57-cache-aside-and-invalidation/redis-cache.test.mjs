import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey, createCachedReader } from './ticket-cache.mjs';
import { createTicketStore } from './ticket-store.mjs';
import { assertLocalRedisUrl, createRedisCache, newRunNamespace } from './redis-cache.mjs';

function fakeClient() {
  const commands = [];
  const data = new Map();
  return {
    commands,
    async get(key) { commands.push(['GET', key]); return data.get(key) ?? null; },
    async set(key, value, options) { commands.push(['SET', key, options]); data.set(key, value); return 'OK'; },
    async del(key) { commands.push(['DEL', key]); return Number(data.delete(key)); },
  };
}

test('node-redis adapter sends GET, atomic SET EX and scoped DEL', async () => {
  const namespace = newRunNamespace();
  const client = fakeClient();
  const cache = createRedisCache({ client, namespace });
  const key = cacheKey(7, 12, namespace);
  assert.equal(await cache.get(key), null);
  await cache.set(key, '{"title":"Example"}', 30);
  assert.equal(await cache.get(key), '{"title":"Example"}');
  assert.equal(await cache.del(key), 1);
  assert.deepEqual(client.commands, [
    ['GET', key], ['SET', key, { EX: 30 }], ['GET', key], ['DEL', key],
  ]);
});

test('the adapter refuses other runs, malformed IDs, and unbounded TTLs', async () => {
  const namespace = newRunNamespace();
  const client = fakeClient();
  const cache = createRedisCache({ client, namespace });
  assert.throws(() => cache.get(cacheKey(7, 12, newRunNamespace())), /outside this run/);
  assert.throws(() => cache.del(`desk:ch57:${namespace}:owner:0:ticket:12`), /valid owner-scoped/);
  assert.throws(() => cache.get('desk:ch56:unrelated'), /outside this run/);
  assert.throws(() => cache.set(cacheKey(7, 12, namespace), 'text', 0), /TTL/);
  assert.throws(() => cache.set(cacheKey(7, 12, namespace), 'text', 301), /TTL/);
  assert.deepEqual(client.commands, []);
  assert.throws(() => createRedisCache({ client, namespace: 'lesson' }), /namespace/);
});

test('the connection guard refuses remote URLs before any connection', () => {
  assert.equal(assertLocalRedisUrl(), 'redis://127.0.0.1:16379');
  for (const url of ['redis://localhost:6379', 'redis://127.0.0.1:16379/1', 'rediss://127.0.0.1:16379']) {
    assert.throws(() => assertLocalRedisUrl(url), /Only the disposable/);
  }
});

test('the existing reader uses the adapter without caching a denied owner', async () => {
  const namespace = newRunNamespace();
  const client = fakeClient();
  const repository = createTicketStore([
    { id: 12, ownerId: 7, title: 'Login', description: 'Help', status: 'open', internalNote: 'secret' },
  ]);
  const reader = createCachedReader({ repository, cache: createRedisCache({ client, namespace }), namespace });
  assert.equal((await reader.read({ id: 7, role: 'user' }, 12)).source, 'database');
  assert.equal((await reader.read({ id: 7, role: 'user' }, 12)).source, 'cache');
  assert.equal((await reader.read({ id: 8, role: 'user' }, 12)).kind, 'not_found');
  assert.equal(repository.readCount(), 2);
  assert.equal(client.commands.filter(([cmd]) => cmd === 'SET').length, 1);
  assert.equal(client.commands.some(([cmd, key]) => cmd === 'SET' && key.includes('owner:8:')), false);
});
