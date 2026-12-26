import { literalPattern } from '../52-administrative-workflows/sql.mjs';

// One schema and one pool are shared by the Chapter 51 and 52 route modules.
// This adapter is deliberately small: no copy of either chapter's domain policy.
export function createSharedRepository(pool, { schema = 'desk_ch54_lab' } = {}) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pg pool is required');
  if (typeof schema !== 'string' || !/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
    throw new TypeError('Invalid repository schema');
  }
  const ownerFields = 'id, title, description, status';
  const adminFields = 'id, owner_id AS "ownerId", title, description, status';
  return {
    async findActiveSession(digest, at) {
      const result = await pool.query(
        `SELECT a.id, a.role FROM ${schema}.sessions AS s
         JOIN ${schema}.accounts AS a ON a.id = s.account_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return result.rows[0] ?? null;
    },
    async createOwned(ownerId, { title, description }) {
      const result = await pool.query(
        `INSERT INTO ${schema}.tickets (owner_id, title, description)
         VALUES ($1, $2, $3) RETURNING ${ownerFields}`, [ownerId, title, description]);
      return result.rows[0];
    },
    async listOwned(ownerId) {
      const result = await pool.query(
        `SELECT ${ownerFields} FROM ${schema}.tickets
         WHERE owner_id = $1 ORDER BY id ASC LIMIT 100`, [ownerId]);
      return result.rows;
    },
    async findOwned(id, ownerId) {
      const result = await pool.query(
        `SELECT ${ownerFields} FROM ${schema}.tickets
         WHERE id = $1 AND owner_id = $2`, [id, ownerId]);
      return result.rows[0] ?? null;
    },
    async editOwned(id, ownerId, fields) {
      const result = await pool.query(
        `UPDATE ${schema}.tickets
         SET title = COALESCE($3::text, title),
             description = COALESCE($4::text, description)
         WHERE id = $1 AND owner_id = $2 RETURNING ${ownerFields}`,
        [id, ownerId, fields.title ?? null, fields.description ?? null]);
      return result.rows[0] ?? null;
    },
    async deleteOwned(id, ownerId) {
      const result = await pool.query(
        `DELETE FROM ${schema}.tickets
         WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, ownerId]);
      return result.rows.length === 1;
    },
    async search({ status, q, after, limit }) {
      const result = await pool.query(
        `SELECT ${adminFields} FROM ${schema}.tickets
         WHERE ($1::text IS NULL OR status = $1)
           AND ($2::text IS NULL OR title ILIKE $2 ESCAPE '!' OR description ILIKE $2 ESCAPE '!')
           AND ($3::integer IS NULL OR id > $3)
         ORDER BY id ASC LIMIT $4`,
        [status ?? null, q === undefined ? null : literalPattern(q), after ?? null, limit + 1]);
      return { rows: result.rows.slice(0, limit), hasMore: result.rows.length > limit };
    },
    async changeIfStatus(id, expectedStatus, status) {
      const result = await pool.query(
        `UPDATE ${schema}.tickets SET status = $3
         WHERE id = $1 AND status = $2 RETURNING ${adminFields}`,
        [id, expectedStatus, status]);
      return result.rows[0] ?? null;
    },
  };
}
