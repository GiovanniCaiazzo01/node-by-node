// Chapter 51 uses an isolated disposable schema, not the production support desk.
// Every ticket read/write filters on the verified session's account ID in SQL.
export function createPgRepository(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pg pool is required');
  const projection = 'id, title, description, status';
  return {
    async findActiveSession(digest, at) {
      const result = await pool.query(
        `SELECT a.id, a.role FROM desk_ch51_lab.sessions AS s
         JOIN desk_ch51_lab.accounts AS a ON a.id = s.account_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return result.rows[0] ?? null;
    },
    async createOwned(ownerId, { title, description }) {
      const result = await pool.query(
        `INSERT INTO desk_ch51_lab.tickets (owner_id, title, description)
         VALUES ($1, $2, $3) RETURNING ${projection}`,
        [ownerId, title, description]);
      return result.rows[0];
    },
    async listOwned(ownerId) {
      const result = await pool.query(
        `SELECT ${projection} FROM desk_ch51_lab.tickets
         WHERE owner_id = $1 ORDER BY id ASC LIMIT 100`, [ownerId]);
      return result.rows;
    },
    async findOwned(id, ownerId) {
      const result = await pool.query(
        `SELECT ${projection} FROM desk_ch51_lab.tickets
         WHERE id = $1 AND owner_id = $2`, [id, ownerId]);
      return result.rows[0] ?? null;
    },
    async editOwned(id, ownerId, fields) {
      // Service validation prevents null values; null here means "not supplied".
      const result = await pool.query(
        `UPDATE desk_ch51_lab.tickets
         SET title = COALESCE($3::text, title),
             description = COALESCE($4::text, description)
         WHERE id = $1 AND owner_id = $2 RETURNING ${projection}`,
        [id, ownerId, fields.title ?? null, fields.description ?? null]);
      return result.rows[0] ?? null;
    },
    async deleteOwned(id, ownerId) {
      const result = await pool.query(
        `DELETE FROM desk_ch51_lab.tickets WHERE id = $1 AND owner_id = $2
         RETURNING id`, [id, ownerId]);
      return result.rows.length === 1;
    },
  };
}
