import { buildApp as buildReference } from './app.mjs';
import { createPgAdminRepository } from './sql.mjs';

// Deliberately broken: the UPDATE has no expected-status condition.
// Run only against the checker's disposable fixture schema.
export function buildApp(options) {
  return buildReference({
    ...options,
    repositoryFactory(pool) {
      const safe = createPgAdminRepository(pool);
      return {
        ...safe,
        async changeIfStatus(id, _expectedStatus, status) {
          const result = await pool.query(
            `UPDATE desk_ch52_lab.tickets SET status = $2 WHERE id = $1
             RETURNING id, owner_id AS "ownerId", title, description, status`, [id, status]);
          return result.rows[0] ?? null;
        },
      };
    },
  });
}
