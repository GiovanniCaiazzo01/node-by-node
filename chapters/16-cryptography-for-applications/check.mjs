import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(process.argv[2] ?? resolve(here, 'solution.js'));
const { issueReceipt, verifyReceipt } = await import(pathToFileURL(target).href);
const key = randomBytes(32);
const otherKey = randomBytes(32);
const opts = { now: 1000, ttlMs: 5000 };
const verifiedAt = { now: 1500 };

function makeSigned(bodyBytes) {
  const body = Buffer.from(bodyBytes).toString('base64url');
  const tag = createHmac('sha256', key).update('support-receipt.v1.').update(body).digest('base64url');
  return `${body}.${tag}`;
}

test('round-trip returns only authenticated ticket ID and expiry', () => {
  const token = issueReceipt(42, key, opts);
  assert.deepEqual(verifyReceipt(token, key, verifiedAt), { ticketId: 42, expiresAt: 6000 });
});

test('valid boundary IDs and default parameters', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const token = issueReceipt(max, key, { now: 0, ttlMs: 1 });
  assert.equal(verifyReceipt(token, key, { now: 0 })?.ticketId, max);
  const defaultToken = issueReceipt(1, key);
  assert.equal(verifyReceipt(defaultToken, key)?.ticketId, 1);
});

test('each issuance contains a fresh 16-byte nonce', () => {
  const a = issueReceipt(42, key, opts);
  const b = issueReceipt(42, key, opts);
  assert.notEqual(a, b);
  for (const token of [a, b]) {
    const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
    assert.equal(Buffer.from(payload.n, 'base64url').length, 16);
  }
});

test('expires exactly at the deadline', () => {
  const token = issueReceipt(42, key, opts);
  assert.equal(verifyReceipt(token, key, { now: 5999 })?.ticketId, 42);
  assert.equal(verifyReceipt(token, key, { now: 6000 }), null);
  assert.equal(verifyReceipt(token, key, { now: 6001 }), null);
});

test('changed message, changed signature, and wrong key fail', () => {
  const token = issueReceipt(42, key, opts);
  const [body, tag] = token.split('.');
  const different = Buffer.from(JSON.stringify({ v: 1, id: 99, exp: 6000, n: 'A'.repeat(22) })).toString('base64url');
  assert.equal(verifyReceipt(`${different}.${tag}`, key, verifiedAt), null);
  const changedTag = `${tag[0] === 'A' ? 'B' : 'A'}${tag.slice(1)}`;
  assert.equal(verifyReceipt(`${body}.${changedTag}`, key, verifiedAt), null);
  assert.equal(verifyReceipt(token, otherKey, verifiedAt), null);
});

test('rejects truncated, extra, empty, badly encoded and too-long tokens', () => {
  const token = issueReceipt(42, key, opts);
  const [body, tag] = token.split('.');
  for (const candidate of ['', 7, null, token + '.x', body, `${body}.`, `.${tag}`,
    `${body}.${tag}=`, `${body}!.${tag}`, `${body}.${tag.slice(1)}`,
    `${body}.${Buffer.from('x').toString('base64url')}`, 'A'.repeat(513),
    `${body}A.${tag}`]) {
    assert.equal(verifyReceipt(candidate, key, verifiedAt), null, String(candidate).slice(0, 30));
  }
});

test('rejects signed but malformed or unexpected claims', () => {
  const nonce = 'A'.repeat(22);
  const valid = { v: 1, id: 42, exp: 6000, n: nonce };
  const bad = [null, [], 'hi', {}, { ...valid, v: 2 }, { ...valid, id: 0 },
    { ...valid, id: '42' }, { ...valid, exp: -1 }, { ...valid, exp: 2.5 },
    { ...valid, n: 'short' }, { ...valid, extra: true }];
  for (const value of bad) {
    assert.equal(verifyReceipt(makeSigned(JSON.stringify(value)), key, verifiedAt), null);
  }
  assert.equal(verifyReceipt(makeSigned('{not-json'), key, verifiedAt), null);
});

test('invalid key is rejected on issuance and verification', () => {
  for (const candidate of ['plaintext secret', Buffer.alloc(31), 1, null]) {
    assert.throws(() => issueReceipt(42, candidate, opts), TypeError);
    assert.throws(() => verifyReceipt('bad', candidate, verifiedAt), TypeError);
  }
});

test('invalid ticket IDs are rejected', () => {
  for (const candidate of [0, -1, 1.5, Infinity, '42', NaN, 2 ** 53]) {
    assert.throws(() => issueReceipt(candidate, key, opts), TypeError);
  }
});

test('invalid issue times, TTLs and overflow are rejected', () => {
  for (const now of [-1, 1.5, Infinity, NaN]) {
    assert.throws(() => issueReceipt(42, key, { now, ttlMs: 1 }), RangeError);
  }
  for (const ttlMs of [0, -1, 1.5, 3_600_001, Infinity]) {
    assert.throws(() => issueReceipt(42, key, { now: 1, ttlMs }), RangeError);
  }
  assert.throws(() => issueReceipt(42, key, { now: Number.MAX_SAFE_INTEGER, ttlMs: 1 }), RangeError);
});

test('invalid verification times fail explicitly', () => {
  const token = issueReceipt(42, key, opts);
  for (const now of [-1, 1.5, Infinity, NaN]) {
    assert.throws(() => verifyReceipt(token, key, { now }), RangeError);
  }
});

test('example prints booleans without disclosing key or token', () => {
  const lines = execFileSync(process.execPath, [resolve(here, 'example.js')], { encoding: 'utf8' }).trim();
  assert.equal(lines, 'Hash is 64 hex digits: true\nValid receipt: true\nExpired receipt: true\nTampering rejected: true');
});
