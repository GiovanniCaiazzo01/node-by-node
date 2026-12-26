import { cacheKey } from './ticket-cache.mjs';

export async function updateTitle({ repository, cache, namespace, principal, id, title }) {
  if (!Number.isSafeInteger(principal?.id) || principal.id <= 0 ||
      !['user', 'admin'].includes(principal.role)) return { kind: 'unauthenticated' };
  if (!Number.isSafeInteger(id) || id <= 0 || typeof title !== 'string' ||
      title.trim().length < 3 || title.trim().length > 80) return { kind: 'invalid' };
  // A null result means no row was changed; never invalidate a different owner's key.
  const row = await repository.editOwned(id, principal.id, { title: title.trim() });
  if (!row) return { kind: 'not_found' };
  try {
    await cache.del(cacheKey(principal.id, id, namespace));
    return { kind: 'ok', ticket: { id: row.id, title: row.title }, cacheInvalidated: true };
  } catch {
    // The database already committed. Report the cache failure without claiming rollback.
    return { kind: 'ok', ticket: { id: row.id, title: row.title }, cacheInvalidated: false };
  }
}
