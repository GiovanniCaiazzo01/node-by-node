// Local teaching adapter. It is not shared across processes or durable.
export function createRepository(seed = []) {
  const rows = new Map(seed.map((row) => [row.id, { ...row }]));
  let nextId = Math.max(0, ...rows.keys()) + 1;
  const owned = (id, ownerId) => {
    const row = rows.get(id);
    return row?.ownerId === ownerId ? row : null;
  };
  return {
    async createOwned(ownerId, fields) {
      const row = { id: nextId++, ownerId, ...fields, status: 'open' };
      rows.set(row.id, row);
      return { ...row };
    },
    async listOwned(ownerId) {
      return [...rows.values()].filter((row) => row.ownerId === ownerId)
        .sort((a, b) => a.id - b.id).map((row) => ({ ...row }));
    },
    async findOwned(id, ownerId) {
      const row = owned(id, ownerId);
      return row ? { ...row } : null;
    },
    async editOwned(id, ownerId, fields) {
      const row = owned(id, ownerId);
      if (!row) return null;
      Object.assign(row, fields);
      return { ...row };
    },
    async deleteOwned(id, ownerId) {
      if (!owned(id, ownerId)) return false;
      rows.delete(id);
      return true;
    },
    snapshot() {
      return [...rows.values()].map((row) => ({ ...row }));
    },
  };
}
