import { buildApp as safeBuildApp } from './app.mjs';

// Deliberately wrong: the WHERE clauses omit owner_id.
// This is runnable only with the disposable chapter fixture.
export function buildApp({ pool, ownerId }) {
  return safeBuildApp({ pool, ownerId, repositoryFactory(db) {
    return {
      async getForOwner(id) {
        const result = await db.query(
          'SELECT id, title, status FROM desk_ch47_lab.tickets WHERE id = $1', [id],
        );
        return result.rows[0] ?? null;
      },
      async changeStatus(id, _ownerId, next) {
        const before = { in_progress: 'open', resolved: 'in_progress' }[next];
        if (!before) return { kind: 'conflict' };
        const client = await db.connect();
        try {
          await client.query('BEGIN');
          const updated = await client.query(
            `UPDATE desk_ch47_lab.tickets SET status = $3
             WHERE id = $1 AND status = $2 RETURNING id, title, status`,
            [id, before, next],
          );
          if (!updated.rowCount) {
            await client.query('ROLLBACK');
            return { kind: 'conflict' };
          }
          await client.query(
            'INSERT INTO desk_ch47_lab.ticket_events (ticket_id, old_status, new_status) VALUES ($1, $2, $3)',
            [id, before, next],
          );
          await client.query('COMMIT');
          return { kind: 'updated', ticket: updated.rows[0] };
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
      },
    };
  } });
}
