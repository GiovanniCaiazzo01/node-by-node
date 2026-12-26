import { buildApp as secureApp } from './app.mjs';
import { createPgRepository } from './sql.mjs';

// Deliberately broken: a valid session can read another owner's ticket.
export function buildApp(options) {
  return secureApp({
    ...options,
    repositoryFactory(pool) {
      const repo = createPgRepository(pool);
      repo.findOwned = async id => {
        const result = await pool.query(
          `SELECT id, title, description, status
           FROM desk_ch51_lab.tickets WHERE id = $1`, [id]);
        return result.rows[0] ?? null;
      };
      return repo;
    },
  });
}
