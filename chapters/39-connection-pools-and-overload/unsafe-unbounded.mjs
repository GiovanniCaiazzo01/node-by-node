// Intentionally wrong: pool.max=2 does NOT bound the number waiting in its queue.
export function createDispatcher(pool) {
  return {
    stats: () => ({ active: 0, waiting: 0 }),
    async read(ticketId) {
      const { rows } = await pool.query(
        'SELECT $1::integer AS ticket_id, pg_sleep(0.12)', [ticketId],
      );
      return rows[0].ticket_id;
    },
  };
}
