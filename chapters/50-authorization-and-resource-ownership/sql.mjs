// The caller supplies a pg Pool. It owns both queries and eventual pool cleanup.
// Only a session digest, never a raw token or caller-provided role, reaches SQL.
export function createPgAccess(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pg pool is required');
  return {
    async findActiveSession(digest, at) {
      const result = await pool.query(
        `SELECT a.id, a.role FROM desk_ch50_lab.sessions AS s
         JOIN desk_ch50_lab.accounts AS a ON a.id = s.account_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return result.rows[0] ?? null;
    },
    async findVisible(ticketId, actorId, isAdmin) {
      const sql = isAdmin === true
        ? `SELECT id, owner_id AS "ownerId", title, status FROM desk_ch50_lab.tickets WHERE id = $1`
        : `SELECT id, owner_id AS "ownerId", title, status FROM desk_ch50_lab.tickets WHERE id = $1 AND owner_id = $2`;
      const result = await pool.query(sql, isAdmin === true ? [ticketId] : [ticketId, actorId]);
      return result.rows[0] ?? null;
    },
    async renameVisible(ticketId, actorId, isAdmin, title) {
      const sql = isAdmin === true
        ? `UPDATE desk_ch50_lab.tickets SET title = $2 WHERE id = $1 RETURNING id, owner_id AS "ownerId", title, status`
        : `UPDATE desk_ch50_lab.tickets SET title = $3 WHERE id = $1 AND owner_id = $2 RETURNING id, owner_id AS "ownerId", title, status`;
      const values = isAdmin === true ? [ticketId, title] : [ticketId, actorId, title];
      const result = await pool.query(sql, values);
      return result.rows[0] ?? null;
    },
  };
}
