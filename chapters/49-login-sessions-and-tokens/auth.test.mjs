import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword } from '../48-registration-and-password-security/password.mjs';
import { currentUser, login, logout } from './auth.mjs';
import { digestToken, issueToken, tokenFromAuthorization, SESSION_LIFETIME_MS } from './tokens.mjs';

const clock = () => Date.UTC(2026, 10, 13);
const password = 'a correct testing passphrase';
const store = {
  users: new Map(), sessions: new Map(),
  async findUser(email) { return this.users.get(email) ?? null; },
  async saveSession(value) { this.sessions.set(value.digest, value); },
  async findActiveSession(digest, at) {
    const session = this.sessions.get(digest);
    return session && session.expiresAt > at ? { id: session.userId, email: 'reader@example.test' } : null;
  },
  async deleteSession(digest) { return this.sessions.delete(digest) ? 1 : 0; },
};

test('opaque token is random, fixed-length, and only its digest is stored', async () => {
  const a = issueToken(clock());
  const b = issueToken(clock());
  assert.match(a.token, /^[a-f0-9]{64}$/);
  assert.notEqual(a.token, b.token);
  assert.notEqual(a.token, a.digest);
  assert.equal(digestToken(a.token), a.digest);
  assert.equal(a.expiresAt.getTime(), clock() + SESSION_LIFETIME_MS);
});

test('Authorization parsing rejects guesses and ambiguous input', async () => {
  const token = issueToken(clock()).token;
  assert.equal(tokenFromAuthorization(`Bearer ${token}`), token);
  for (const value of [null, 'Bearer guess', `Basic ${token}`, `Bearer ${token},${token}`, `Bearer ${token} extra`]) {
    assert.equal(tokenFromAuthorization(value), null);
  }
  assert.equal(digestToken('not-a-token'), null);
});

test('invalid login never creates a session', async () => {
  const before = store.sessions.size;
  assert.equal((await login(store, { email: 'invalid', password }, clock)).kind, 'invalid');
  assert.equal((await login(store, { email: 'nobody@example.test', password }, clock)).kind, 'denied');
  assert.equal(store.sessions.size, before);
});

test('login, expiry and logout share a revocable store', async () => {
  store.users.set('reader@example.test', { id: 7, email: 'reader@example.test', password_hash: await hashPassword(password) });
  assert.equal((await login(store, { email: 'READER@example.test', password: 'incorrect test password' }, clock)).kind, 'denied');
  const issued = await login(store, { email: ' READER@example.test ', password }, clock);
  assert.equal(issued.kind, 'ok');
  assert.equal(store.sessions.has(issued.token), false, 'do not persist raw bearer token');
  const header = `Bearer ${issued.token}`;
  assert.deepEqual(await currentUser(store, header, clock), { id: 7, email: 'reader@example.test' });
  assert.equal(await currentUser(store, header, () => clock() + SESSION_LIFETIME_MS), null);
  assert.equal(await logout(store, header), true);
  assert.equal(await currentUser(store, header, clock), null);
  assert.equal(await logout(store, header), false);
});
