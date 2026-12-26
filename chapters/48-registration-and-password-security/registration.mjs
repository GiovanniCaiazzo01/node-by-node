import { acceptablePassword, hashPassword } from './password.mjs';

// A deliberately narrow ASCII email policy for this teaching application.
// Real account identity and email verification need a deliberate provider policy.
export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) return null;
  return email;
}

export async function registerUser(pool, input) {
  const email = normalizeEmail(input?.email);
  if (!email || !acceptablePassword(input?.password)) return { kind: 'invalid' };
  const hash = await hashPassword(input.password);
  // The UNIQUE constraint, not a preceding SELECT, arbitrates concurrent inserts.
  const result = await pool.query(
    `INSERT INTO desk_ch48_lab.users (email, password_hash)
     VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, email`,
    [email, hash],
  );
  if (result.rowCount === 0) return { kind: 'duplicate' };
  return { kind: 'created', user: result.rows[0] };
}
