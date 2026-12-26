// A deterministic stand-in for a remote Redis GET / SET EX / DEL interface.
export function createMemoryCache({ now = () => Date.now() } = {}) {
  const entries = new Map();
  return {
    async get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (now() >= entry.expiresAt) {
        entries.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(key, value, seconds) {
      if (!Number.isSafeInteger(seconds) || seconds <= 0 || typeof value !== 'string') {
        throw new TypeError('Expected a string value and a positive TTL');
      }
      entries.set(key, { value, expiresAt: now() + seconds * 1000 });
    },
    async del(key) { return Number(entries.delete(key)); },
    size() { return entries.size; },
  };
}
