import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { acceptablePassword, hashPassword } from '../chapters/48-registration-and-password-security/password.mjs';
import { normalizeEmail } from '../chapters/48-registration-and-password-security/registration.mjs';
import { createSharedRepository } from '../chapters/54-integration-and-negative-case-tests/sql.mjs';

export function openPool(password = process.env.CAPSTONE_DB_PASSWORD, { restore = false, compose = false } = {}) {
  if (!password) throw new Error('Set CAPSTONE_DB_PASSWORD for the disposable capstone database');
  const pool = new pg.Pool({
    host: compose ? 'postgres' : '127.0.0.1',
    port: compose ? 5432 : (restore ? 55487 : 55486), database: 'support_desk_capstone',
    user: 'desk_capstone', password, max: 4, connectionTimeoutMillis: 2000, statement_timeout: 5000,
  });
  pool.on('error', error => console.error('Idle PostgreSQL connection failed:', error.code ?? 'unknown error'));
  return pool;
}

export async function registerAccount(pool, { email: inputEmail, password } = {}) {
  const email = normalizeEmail(inputEmail);
  if (!email || !acceptablePassword(password)) return { kind: 'invalid' };
  const hash = await hashPassword(password);
  const { rows } = await pool.query(
    `INSERT INTO support_desk.accounts (email, password_hash)
     VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, email`, [email, hash]);
  return rows.length ? { kind: 'created', user: rows[0] } : { kind: 'duplicate' };
}

export function createRepository(pool) {
  return {
    ...createSharedRepository(pool, { schema: 'support_desk' }),
    async findUser(email) {
      const { rows } = await pool.query(
        'SELECT id, password_hash FROM support_desk.accounts WHERE email = $1', [email]);
      return rows[0] ?? null;
    },
    async findActiveSession(digest, at) {
      const { rows } = await pool.query(
        `SELECT a.id, a.email, a.role FROM support_desk.sessions AS s
         JOIN support_desk.accounts AS a ON a.id = s.account_id
         WHERE s.token_digest = $1 AND s.expires_at > $2`, [digest, at]);
      return rows[0] ?? null;
    },
    async saveSession({ digest, userId, expiresAt }) {
      await pool.query(
        'INSERT INTO support_desk.sessions (token_digest, account_id, expires_at) VALUES ($1, $2, $3)',
        [digest, userId, expiresAt]);
    },
    async deleteSession(digest) {
      const result = await pool.query('DELETE FROM support_desk.sessions WHERE token_digest = $1', [digest]);
      return result.rowCount;
    },
    async changeIfStatus(id, expectedStatus, status) {
      const client = await pool.connect();
      let discard = false;
      // The pool only listens for errors on idle clients. Without this, losing
      // the connection mid-transaction would crash the process.
      const onError = () => { discard = true; };
      client.on('error', onError);
      try {
        await client.query('BEGIN');
        const { rows: [updated] } = await client.query(
          `UPDATE support_desk.tickets SET status = $3
           WHERE id = $1 AND status = $2 RETURNING id, owner_id AS "ownerId", title, description, status`,
          [id, expectedStatus, status]);
        if (updated) {
          await client.query(
            `INSERT INTO support_desk.outbox (event_id, owner_id, ticket_id, status) VALUES ($1, $2, $3, $4)`,
            [`evt-${randomUUID()}`, updated.ownerId, updated.id, updated.status]);
        }
        await client.query('COMMIT');
        return updated ?? null;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { discard = true; }
        throw error;
      } finally {
        client.removeListener('error', onError);
        client.release(discard);
      }
    },
  };
}
