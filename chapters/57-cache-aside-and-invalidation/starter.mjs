// Lab: make a successful, authorized database update invalidate the matching cache key.
// Read lab.md before changing this file.
export async function updateTitle({ repository, cache, namespace, principal, id, title }) {
  if (!Number.isSafeInteger(principal?.id) || principal.id <= 0) return { kind: 'unauthenticated' };
  const row = await repository.editOwned(id, principal.id, { title });
  if (!row) return { kind: 'not_found' };
  // TODO: Invalidate the owner-scoped entry *after* the database write succeeded.
  return { kind: 'ok', ticket: { id: row.id, title: row.title }, cacheInvalidated: false };
}
