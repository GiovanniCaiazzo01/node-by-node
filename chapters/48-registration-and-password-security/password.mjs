import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
// OWASP's first scrypt profile, for when Argon2id is not available.
const N = 2 ** 17;
const r = 8;
const p = 1;
const OPTIONS = { N, r, p, maxmem: 256 * 1024 * 1024 };
const KEY_BYTES = 64;
const SALT_BYTES = 16;
const PREFIX = `scrypt-v1$${N}$${r}$${p}`;
const RECORD = /^scrypt-v1\$131072\$8\$1\$([0-9a-f]{32})\$([0-9a-f]{128})$/;

export function acceptablePassword(value) {
  // Strength depends on characters (code points); hashing cost depends on bytes.
  return typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 256 &&
    [...value].length >= 12;
}

export async function hashPassword(password) {
  if (!acceptablePassword(password)) throw new RangeError('Password must have at least 12 characters and at most 256 UTF-8 bytes');
  const salt = randomBytes(SALT_BYTES);
  const key = await scrypt(password, salt, KEY_BYTES, OPTIONS);
  return `${PREFIX}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password, record) {
  if (!acceptablePassword(password) || typeof record !== 'string') return false;
  const match = RECORD.exec(record);
  if (!match) return false; // Refuse unknown algorithms/parameters before doing costly work.
  const salt = Buffer.from(match[1], 'hex');
  const expected = Buffer.from(match[2], 'hex');
  const actual = await scrypt(password, salt, KEY_BYTES, OPTIONS);
  return timingSafeEqual(actual, expected);
}
