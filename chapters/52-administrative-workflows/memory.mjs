// A teaching repository. It does not persist data or synchronize processes.
export function createRepository(seed = []) {
  const rows = new Map(seed.map((row) => [row.id, { ...row }]));
  return {
    async search({ status, q, after, limit }) {
      const term = q?.toLowerCase();
      const matches = [...rows.values()]
        .filter((row) => (after === undefined || row.id > after) &&
          (status === undefined || row.status === status) &&
          (term === undefined || row.title.toLowerCase().includes(term) ||
            row.description.toLowerCase().includes(term)))
        .sort((a, b) => a.id - b.id);
      const page = matches.slice(0, limit + 1);
      return { rows: page.slice(0, limit).map((row) => ({ ...row })), hasMore: page.length > limit };
    },
    async changeIfStatus(id, expectedStatus, status) {
      const row = rows.get(id);
      if (!row || row.status !== expectedStatus) return null;
      row.status = status;
      return { ...row };
    },
    snapshot() { return [...rows.values()].map((row) => ({ ...row })); },
  };
}
