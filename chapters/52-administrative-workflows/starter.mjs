// Copy this file to my-queue.mjs. Fill in search and changeIfStatus.
// Preserve the input rows and return copies rather than mutable references.
export function createRepository(seed = []) {
  const rows = new Map(seed.map((row) => [row.id, { ...row }]));
  return {
    async search({ status, q, after, limit }) {
      // TODO: apply all filters, order by ID and fetch limit + 1 rows.
      return { rows: [], hasMore: false };
    },
    async changeIfStatus(id, expectedStatus, status) {
      // TODO: change a ticket only when its current status equals expectedStatus.
      return null;
    },
    snapshot() { return [...rows.values()].map((row) => ({ ...row })); },
  };
}
