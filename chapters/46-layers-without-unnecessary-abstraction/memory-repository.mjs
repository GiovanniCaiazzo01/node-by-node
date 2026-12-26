const sample = [
  { id: 101, title: 'Printer offline', status: 'open' },
  { id: 102, title: 'Password reset', status: 'in_progress' }
];

// This in-memory adapter makes the storage contract observable without SQL.
export function makeMemoryRepository(seed = sample) {
  const rows = new Map(seed.map((ticket) => [ticket.id, { ...ticket }]));
  return {
    async load(id) {
      const ticket = rows.get(id);
      return ticket ? { ...ticket } : null;
    },
    async compareAndSetStatus(id, expected, next) {
      const ticket = rows.get(id);
      if (!ticket || ticket.status !== expected) return null;
      const changed = { ...ticket, status: next };
      rows.set(id, changed);
      return { ...changed };
    }
  };
}
