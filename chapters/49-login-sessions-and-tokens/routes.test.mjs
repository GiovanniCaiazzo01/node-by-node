import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword } from '../48-registration-and-password-security/password.mjs';
import { registerAuthRoutes } from './routes.mjs';
import { SESSION_LIFETIME_MS } from './tokens.mjs';

const timestamp = Date.UTC(2026, 10, 13);
function setup(store, options = {}) {
  const routes = new Map();
  const app = {
    post(path, settings, handler) { routes.set(`POST ${path}`, { settings, handler }); },
    get(path, settings, handler) { routes.set(`GET ${path}`, { settings, handler }); },
  };
  registerAuthRoutes(app, { store, now: () => timestamp, ...options });
  return async (method, path, { body, authorization } = {}) => {
    const route = routes.get(`${method} ${path}`);
    assert.ok(route, `route ${method} ${path}`);
    const reply = {
      statusCode: 200, headers: {},
      code(value) { this.statusCode = value; return this; },
      header(name, value) { this.headers[name.toLowerCase()] = value; return this; },
      send(value) { this.payload = value; return this; },
    };
    route.settings.onRequest({}, reply, () => {});
    await route.handler({ body, headers: { authorization } }, reply);
    return reply;
  };
}

test('routes issue a session, reveal only a public user, and revoke a login', async () => {
  const password = 'a sufficiently long passphrase';
  const user = { id: 1, email: 'reader@example.test', password_hash: await hashPassword(password) };
  const sessions = new Map();
  const store = {
    async findUser(email) { return email === user.email ? user : null; },
    async saveSession(session) { sessions.set(session.digest, session); },
    async findActiveSession(digest, at) {
      const session = sessions.get(digest);
      return session && session.expiresAt > at ? { id: user.id, email: user.email } : null;
    },
    async deleteSession(digest) { return sessions.delete(digest) ? 1 : 0; },
  };
  const request = setup(store);
  const denied = await request('POST', '/auth/login', { body: { email: user.email, password: 'invalid wrong password' } });
  assert.equal(denied.statusCode, 401);
  assert.equal(denied.headers['www-authenticate'], 'Bearer');
  const first = await request('POST', '/auth/login', { body: { email: user.email, password } });
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers['cache-control'], 'no-store');
  assert.equal(Date.parse(first.payload.expiresAt), timestamp + SESSION_LIFETIME_MS);
  const token = first.payload.token;
  assert.equal(sessions.has(token), false);
  const me = await request('GET', '/auth/me', { authorization: `Bearer ${token}` });
  assert.deepEqual(me.payload, { id: 1, email: user.email });
  for (const [method, path] of [['GET', '/auth/me'], ['POST', '/auth/logout']]) {
    const anonymous = await request(method, path);
    assert.equal(anonymous.statusCode, 401);
    assert.equal(anonymous.headers['www-authenticate'], 'Bearer');
  }
  assert.equal((await request('POST', '/auth/logout', { authorization: `Bearer ${token}` })).statusCode, 204);
  assert.equal((await request('GET', '/auth/me', { authorization: `Bearer ${token}` })).statusCode, 401);
  assert.equal(sessions.size, 0);
});

test('deliberately skipped deletion leaves the session active', async () => {
  const password = 'a second adequate passphrase';
  const user = { id: 2, email: 'reader@example.test', password_hash: await hashPassword(password) };
  const sessions = new Map();
  const store = {
    async findUser() { return user; },
    async saveSession(value) { sessions.set(value.digest, value); },
    async findActiveSession(digest, at) {
      const session = sessions.get(digest);
      return session && session.expiresAt > at ? { id: user.id, email: user.email } : null;
    },
    async deleteSession(digest) { return sessions.delete(digest) ? 1 : 0; },
  };
  const request = setup(store, { signOut: async () => true });
  const { payload: { token } } = await request('POST', '/auth/login', { body: { email: user.email, password } });
  assert.equal((await request('POST', '/auth/logout', { authorization: `Bearer ${token}` })).statusCode, 204);
  assert.equal((await request('GET', '/auth/me', { authorization: `Bearer ${token}` })).statusCode, 200);
});
