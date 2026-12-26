// This module models cache-aside. The cache is an optional copy; the repository is authoritative.
const validId = (value) => Number.isSafeInteger(value) && value > 0;
const validNamespace = (value) => typeof value === 'string' && /^[a-z0-9-]{1,32}$/.test(value);

export function cacheKey(ownerId, ticketId, namespace = 'lesson') {
  if (!validId(ownerId) || !validId(ticketId) || !validNamespace(namespace)) {
    throw new TypeError('Expected positive owner/ticket IDs and a short safe namespace');
  }
  return `desk:ch57:${namespace}:owner:${ownerId}:ticket:${ticketId}`;
}

function publicTicket(row) {
  return { id: row.id, title: row.title, description: row.description, status: row.status };
}

function validCachedTicket(value, expectedId) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === 'description,id,status,title' &&
    value.id === expectedId && typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    ['open', 'in_progress', 'resolved'].includes(value.status);
}

export function createCachedReader({ repository, cache, namespace = 'lesson', ttlSeconds = 30 }) {
  if (!validNamespace(namespace) || !Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 300) {
    throw new TypeError('Expected a safe namespace and TTL between 1 and 300 seconds');
  }
  const counts = { hits: 0, misses: 0, dbReads: 0, cacheErrors: 0 };

  async function read(principal, id) {
    // A session boundary must create this principal; never trust a caller-supplied owner ID.
    if (!validId(principal?.id) || !['user', 'admin'].includes(principal.role)) {
      return { kind: 'unauthenticated' };
    }
    if (!validId(id)) return { kind: 'invalid' };
    const key = cacheKey(principal.id, id, namespace);
    try {
      const raw = await cache.get(key);
      if (raw !== null) {
        const candidate = JSON.parse(raw);
        if (validCachedTicket(candidate, id)) {
          counts.hits++;
          return { kind: 'ok', ticket: candidate, source: 'cache' };
        }
      }
    } catch {
      // A broken optional cache must not turn into a successful authorization decision.
      counts.cacheErrors++;
    }

    counts.misses++;
    counts.dbReads++;
    const row = await repository.findOwned(id, principal.id);
    if (!row) return { kind: 'not_found' }; // Do not cache a missing/private row.
    const ticket = publicTicket(row);
    try {
      await cache.set(key, JSON.stringify(ticket), ttlSeconds);
    } catch {
      counts.cacheErrors++; // The authoritative read still succeeded.
    }
    return { kind: 'ok', ticket, source: 'database' };
  }

  return { read, metrics: () => ({ ...counts }) };
}
