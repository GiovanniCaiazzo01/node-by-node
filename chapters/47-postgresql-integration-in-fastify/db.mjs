// One repository contract for Fastify, using SQL values rather than SQL string interpolation.
export function createTicketRepository(pool) {
  return {
    async getForOwner(id, ownerId) {
      const result = await pool.query(
        'SELECT id, title, status FROM desk_ch47_lab.tickets WHERE id = $1 AND owner_id = $2',
        [id, ownerId],
      );
      return result.rows[0] ?? null;
    },

    async changeStatus(id, ownerId, nextStatus) {
      const expected = { in_progress: 'open', resolved: 'in_progress' }[nextStatus];
      if (!expected) return { kind: 'conflict' };

      // Both writes must use one checked-out client, not pool.query().
      const client = await pool.connect();
      let destroyClient = false;
      // The pool only listens for errors on idle clients. Without this listener,
      // losing the connection mid-transaction would crash the process.
      const onError = () => { destroyClient = true; };
      client.on('error', onError);
      try {
        await client.query('BEGIN');
        const changed = await client.query(
          `UPDATE desk_ch47_lab.tickets
           SET status = $4
           WHERE id = $1 AND owner_id = $2 AND status = $3
           RETURNING id, title, status`,
          [id, ownerId, expected, nextStatus],
        );
        if (changed.rowCount === 0) {
          const found = await client.query(
            'SELECT 1 FROM desk_ch47_lab.tickets WHERE id = $1 AND owner_id = $2',
            [id, ownerId],
          );
          await client.query('ROLLBACK');
          return { kind: found.rowCount === 0 ? 'not_found' : 'conflict' };
        }
        await client.query(
          `INSERT INTO desk_ch47_lab.ticket_events (ticket_id, old_status, new_status)
           VALUES ($1, $2, $3)`,
          [id, expected, nextStatus],
        );
        await client.query('COMMIT');
        return { kind: 'updated', ticket: changed.rows[0] };
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // A failed rollback leaves this connection unsafe to reuse.
          destroyClient = true;
        }
        throw error;
      } finally {
        client.removeListener('error', onError);
        client.release(destroyClient);
      }
    },
  };
}
