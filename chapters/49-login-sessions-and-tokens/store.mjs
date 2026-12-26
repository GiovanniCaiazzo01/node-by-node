// Parameterized queries against a dedicated, disposable Chapter 49 schema.
export function createPgStore(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A pg pool is required');
  return {
    async findUser(email) {
      const result = await pool.query(
        'SELECT id, email, password_hash FROM desk_ch49_lab.users WHERE email = $1', [email]);
      return result.rows[0] ?? null;
    },
    async saveSession({ digest, userId, expiresAt }) {
      await pool.query(
        'INSERT INTO desk_ch49_lab.sessions (token_digest, user_id, expires_at) VALUES ($1, $2, $3)',
        [digest, userId, expiresAt]);
    },
    async findActiveSession(digest, at) {
      const result = await pool.query(
        `SELECT u.id, u.email FROM desk_ch49_lab.sessions s
         JOIN desk_ch49_lab.users u ON u.id = s.user_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return result.rows[0] ?? null;
    },
    async deleteSession(digest) {
      const result = await pool.query(
        'DELETE FROM desk_ch49_lab.sessions WHERE token_digest = $1', [digest]);
      return result.rowCount;
    },
  };
}
