import { randomUUID } from 'node:crypto';
import { cacheKey } from './ticket-cache.mjs';

export const LOCAL_REDIS_URL = 'redis://127.0.0.1:16379';

export function assertLocalRedisUrl(url = LOCAL_REDIS_URL) {
  if (url !== LOCAL_REDIS_URL) throw new TypeError('Only the disposable 127.0.0.1:16379 Redis server is permitted');
  return url;
}

// Exactly 32 lowercase hexadecimal characters fit Chapter 57's namespace rule.
export function newRunNamespace() { return randomUUID().replaceAll('-', ''); }

export function createRedisCache({ client, namespace }) {
  if (!/^[0-9a-f]{32}$/.test(namespace ?? '')) {
    throw new TypeError('Expected a fresh 32-character lowercase hexadecimal namespace');
  }
  if (!client || ['get', 'set', 'del'].some((command) => typeof client[command] !== 'function')) {
    throw new TypeError('Expected a connected node-redis command client');
  }
  const prefix = `desk:ch57:${namespace}:`;
  function ownedKey(key) {
    if (typeof key !== 'string' || !key.startsWith(prefix)) throw new TypeError('Key is outside this run');
    const match = /^owner:([1-9][0-9]*):ticket:([1-9][0-9]*)$/.exec(key.slice(prefix.length));
    if (!match || cacheKey(Number(match[1]), Number(match[2]), namespace) !== key) {
      throw new TypeError('Expected a valid owner-scoped ticket key');
    }
    return key;
  }
  return Object.freeze({
    get(key) { return client.get(ownedKey(key)); },
    set(key, value, seconds) {
      if (typeof value !== 'string' || !Number.isSafeInteger(seconds) || seconds < 1 || seconds > 300) {
        throw new TypeError('Expected a string and a TTL of 1–300 seconds');
      }
      // Redis applies the value and its expiration in the same SET command.
      return client.set(ownedKey(key), value, { EX: seconds });
    },
    del(key) { return client.del(ownedKey(key)); },
  });
}

export async function connectLocalRedis(url = LOCAL_REDIS_URL) {
  assertLocalRedisUrl(url); // Validate before loading dependencies or opening a socket.
  const { createClient } = await import('redis');
  const client = createClient({
    url,
    socket: { connectTimeout: 2_000, socketTimeout: 5_000, reconnectStrategy: false },
  });
  client.on('error', () => console.error('Local Redis connection error (details omitted)'));
  try {
    await client.connect();
    return client;
  } catch (error) {
    if (client.isOpen) await client.destroy();
    throw error;
  }
}
