import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const MAX_TTL_MS = 3_600_000;
const MAX_TOKEN_LENGTH = 512;
const B64URL = /^[A-Za-z0-9_-]+$/;

function requireKey(key) {
  if (!Buffer.isBuffer(key) || key.length < 32) {
    throw new TypeError('The signing key must be a Buffer of at least 32 bytes');
  }
}

function validTime(now) {
  return Number.isSafeInteger(now) && now >= 0;
}

function mac(message, key) {
  // Prefix keeps this key's use for receipts separate from other HMAC formats.
  return createHmac('sha256', key).update('support-receipt.v1.').update(message).digest();
}

function decodeCanonical(text) {
  if (!B64URL.test(text)) return null;
  const bytes = Buffer.from(text, 'base64url');
  return bytes.toString('base64url') === text ? bytes : null;
}

export function issueReceipt(ticketId, key, { now = Date.now(), ttlMs = 60_000 } = {}) {
  requireKey(key);
  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    throw new TypeError('ticketId must be a positive safe integer');
  }
  if (!validTime(now) || !Number.isSafeInteger(ttlMs) || ttlMs <= 0 ||
      ttlMs > MAX_TTL_MS || !Number.isSafeInteger(now + ttlMs)) {
    throw new RangeError('Invalid issuance time or TTL');
  }
  const payload = { v: 1, id: ticketId, exp: now + ttlMs, n: randomBytes(16).toString('base64url') };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${mac(body, key).toString('base64url')}`;
}

export function verifyReceipt(token, key, { now = Date.now() } = {}) {
  requireKey(key);
  if (!validTime(now)) throw new RangeError('Invalid verification time');
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, tagText] = parts;
  const bodyBytes = decodeCanonical(body);
  const signature = decodeCanonical(tagText);
  if (!bodyBytes || !signature || signature.length !== 32) return null;
  const expected = mac(body, key);
  if (!timingSafeEqual(signature, expected)) return null;

  // Only interpret claims after authenticating the exact encoded bytes.
  let payload;
  try { payload = JSON.parse(bodyBytes.toString('utf8')); } catch { return null; }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).sort().join(',') !== 'exp,id,n,v' ||
      payload.v !== 1 || !Number.isSafeInteger(payload.id) || payload.id <= 0 ||
      !validTime(payload.exp) || typeof payload.n !== 'string' ||
      payload.n.length !== 22 || decodeCanonical(payload.n)?.length !== 16 ||
      now >= payload.exp) return null;
  return { ticketId: payload.id, expiresAt: payload.exp };
}
