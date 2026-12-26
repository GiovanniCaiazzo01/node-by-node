import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptablePassword, hashPassword, verifyPassword } from './password.mjs';

test('correct and wrong passwords; no plaintext in record', async () => {
  const password = 'correct horse battery staple';
  const stored = await hashPassword(password);
  assert.match(stored, /^scrypt-v1\$131072\$8\$1\$/);
  assert.equal(stored.includes(password), false);
  assert.equal(await verifyPassword(password, stored), true);
  assert.equal(await verifyPassword('incorrect horse battery staple', stored), false);
});

test('same password gets independent random salts', async () => {
  const first = await hashPassword('a memorable passphrase!');
  const second = await hashPassword('a memorable passphrase!');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('a memorable passphrase!', second), true);
});

test('invalid records are rejected without accepting a fabricated format', async () => {
  const record = await hashPassword('good password indeed');
  assert.equal(await verifyPassword('good password indeed', record.replace('131072', '1024')), false);
  assert.equal(await verifyPassword('good password indeed', record.slice(0, -1) + 'z'), false);
  assert.equal(await verifyPassword('good password indeed', 'plaintext'), false);
});

test('count characters for the minimum and bytes for the maximum', async () => {
  assert.equal(acceptablePassword('short'), false);
  assert.equal(acceptablePassword('x'.repeat(257)), false);
  assert.equal(acceptablePassword('🦊'.repeat(3)), false, '12 bytes but only 3 characters');
  assert.equal(acceptablePassword('🦊'.repeat(64)), true);
  assert.equal(acceptablePassword('🦊'.repeat(65)), false);
  await assert.rejects(hashPassword('short'), RangeError);
});
