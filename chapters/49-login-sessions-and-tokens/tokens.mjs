import { createHash, randomBytes } from 'node:crypto';

// A token is 32 cryptographically random bytes, shown as 64 lowercase hex digits.
const TOKEN = /^[0-9a-f]{64}$/;
export const SESSION_LIFETIME_MS = 15 * 60 * 1000; // Absolute expiry: requests do not extend it.

export function digestToken(token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return null;
  return createHash('sha256').update(token, 'ascii').digest('hex');
}

export function tokenFromAuthorization(header) {
  if (typeof header !== 'string') return null;
  const match = /^Bearer ([0-9a-f]{64})$/.exec(header);
  return match?.[1] ?? null;
}

export function issueToken(nowMs = Date.now()) {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new RangeError('Invalid clock');
  const token = randomBytes(32).toString('hex');
  return {
    token,
    digest: digestToken(token),
    expiresAt: new Date(nowMs + SESSION_LIFETIME_MS),
  };
}
