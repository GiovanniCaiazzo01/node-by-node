// One fresh, disposable repository is shared by the actual Chapter 51 and 52 services.
// This is an in-memory integration fixture, not an HTTP server or PostgreSQL substitute.
export function makeDesk() {
  const rows = new Map([
    [10, { id: 10, ownerId: 1, title: 'Cannot log in', description: 'Reset link failed', status: 'open', internalNote: 'staff only' }],
    [11, { id: 11, ownerId: 2, title: 'Billing question', description: 'Duplicate payment', status: 'open', internalNote: 'staff only' }],
  ]);
  let nextId = 12;
  const copy = row => row ? { ...row } : null;
  const owned = (id, ownerId) => {
    const row = rows.get(id);
    return row?.ownerId === ownerId ? row : null;
  };
  const repo = {
    async createOwned(ownerId, fields) {
      const row = { id: nextId++, ownerId, ...fields, status: 'open' };
      rows.set(row.id, row);
      return copy(row);
    },
    async listOwned(ownerId) {
      return [...rows.values()].filter(row => row.ownerId === ownerId)
        .sort((a, b) => a.id - b.id).map(copy);
    },
    async findOwned(id, ownerId) { return copy(owned(id, ownerId)); },
    async editOwned(id, ownerId, fields) {
      const row = owned(id, ownerId);
      if (!row) return null;
      Object.assign(row, fields);
      return copy(row);
    },
    async deleteOwned(id, ownerId) {
      if (!owned(id, ownerId)) return false;
      return rows.delete(id);
    },
    async search({ status, q, after, limit }) {
      const term = q?.toLowerCase();
      const matches = [...rows.values()]
        .filter(row => (status === undefined || row.status === status) &&
          (after === undefined || row.id > after) &&
          (term === undefined || row.title.toLowerCase().includes(term) ||
            row.description.toLowerCase().includes(term)))
        .sort((a, b) => a.id - b.id);
      return { rows: matches.slice(0, limit).map(copy), hasMore: matches.length > limit };
    },
    async changeIfStatus(id, expectedStatus, status) {
      const row = rows.get(id);
      if (!row || row.status !== expectedStatus) return null;
      row.status = status;
      return copy(row);
    },
    snapshot() { return [...rows.values()].sort((a, b) => a.id - b.id).map(copy); },
  };
  return {
    repo,
    alice: { id: 1, role: 'user' },
    bob: { id: 2, role: 'user' },
    admin: { id: 3, role: 'admin' },
  };
}
