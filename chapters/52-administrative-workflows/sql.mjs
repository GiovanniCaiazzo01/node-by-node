// PostgreSQL adapter for the Chapter 52 disposable schema.
// The SQL queries never accept table names, SQL fragments or role claims from HTTP.
export function literalPattern(term) {
  // A deliberate '!' escape avoids ambiguity between SQL and JS backslashes.
  return `%${term.replace(/[!%_]/g, character => `!${character}`)}%`;
}

export function createPgAdminRepository(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pg pool is required');
  const fields = 'id, owner_id AS "ownerId", title, description, status';
  return {
    async findActiveSession(digest, at) {
      const result = await pool.query(
        `SELECT a.id, a.role FROM desk_ch52_lab.sessions AS s
         JOIN desk_ch52_lab.accounts AS a ON a.id = s.account_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return result.rows[0] ?? null;
    },
    async search({ status, q, after, limit }) {
      const result = await pool.query(
        `SELECT ${fields} FROM desk_ch52_lab.tickets
         WHERE ($1::text IS NULL OR status = $1)
           AND ($2::text IS NULL OR title ILIKE $2 ESCAPE '!' OR description ILIKE $2 ESCAPE '!')
           AND ($3::integer IS NULL OR id > $3)
         ORDER BY id ASC LIMIT $4`,
        [status ?? null, q === undefined ? null : literalPattern(q), after ?? null, limit + 1]);
      return { rows: result.rows.slice(0, limit), hasMore: result.rows.length > limit };
    },
    async changeIfStatus(id, expectedStatus, status) {
      const result = await pool.query(
        `UPDATE desk_ch52_lab.tickets SET status = $3
         WHERE id = $1 AND status = $2 RETURNING ${fields}`,
        [id, expectedStatus, status]);
      return result.rows[0] ?? null;
    },
  };
}
