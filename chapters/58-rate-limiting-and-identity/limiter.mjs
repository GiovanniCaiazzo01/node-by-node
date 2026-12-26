import { isIP } from 'node:net';

// A validated session user ID is supplied by the server, not the request body.
export function selectIdentity({ userId = null, remoteAddress }) {
  if (userId !== null) {
    if (!Number.isSafeInteger(userId) || userId < 1) throw new TypeError('Expected a verified positive user ID');
    return `user:${userId}`;
  }
  if (typeof remoteAddress !== 'string' || isIP(remoteAddress) === 0) {
    throw new TypeError('Expected a socket IP address');
  }
  // Forwarded headers do not participate in identity without a configured trusted proxy.
  return `ip:${remoteAddress.toLowerCase()}`;
}

// A deterministic model of a counter window, not a Redis server or shared process state.
export function createMemoryCounter(now = () => Date.now()) {
  const entries = new Map();
  return {
    async consume(identity, windowSeconds) {
      if (typeof identity !== 'string' || identity.length === 0 ||
          !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 3600) {
        throw new TypeError('Expected an identity and a 1–3600 second window');
      }
      const timestamp = now();
      if (!Number.isFinite(timestamp)) throw new TypeError('Clock must return milliseconds');
      let entry = entries.get(identity);
      if (!entry || timestamp >= entry.expiresAt) {
        entry = { count: 0, expiresAt: timestamp + windowSeconds * 1000 };
      }
      entry.count += 1;
      entries.set(identity, entry);
      return { count: entry.count, ttl: Math.max(1, Math.ceil((entry.expiresAt - timestamp) / 1000)) };
    },
  };
}

export async function decide({ counter, identity, limit = 3, windowSeconds = 20 }) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 ||
      !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 3600) {
    throw new TypeError('Expected a limit of 1–1000 and a window of 1–3600 seconds');
  }
  const { count, ttl } = await counter.consume(identity, windowSeconds);
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(ttl) || ttl < 1) {
    throw new Error('Counter returned an invalid count or TTL');
  }
  return Object.freeze({
    status: count <= limit ? 200 : 429,
    remaining: Math.max(0, limit - count),
    retryAfter: count <= limit ? null : ttl,
  });
}
