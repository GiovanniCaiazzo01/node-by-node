// An in-memory substitute for the Chapter 51 SQL repository, not a database test.
export function createTicketStore(initialRows) {
  const rows = new Map(initialRows.map((row) => [row.id, { ...row }]));
  let reads = 0;
  return {
    async findOwned(id, ownerId) {
      reads++;
      const row = rows.get(id);
      return row?.ownerId === ownerId ? { ...row } : null;
    },
    async editOwned(id, ownerId, fields) {
      const row = rows.get(id);
      if (!row || row.ownerId !== ownerId) return null;
      Object.assign(row, fields);
      return { ...row };
    },
    snapshot(id) { const row = rows.get(id); return row ? { ...row } : null; },
    readCount() { return reads; },
  };
}
