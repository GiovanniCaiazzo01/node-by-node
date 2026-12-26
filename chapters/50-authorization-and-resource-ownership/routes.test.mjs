import test from 'node:test';
import assert from 'node:assert/strict';
import { digestToken } from '../49-login-sessions-and-tokens/tokens.mjs';
import { registerTicketRoutes } from './routes.mjs';
import { readTicket, renameTicket } from './policy.mjs';
import { createRepository } from './memory.mjs';

const token = 'a'.repeat(64);
function fixture() {
  const registrations = new Map();
  const repo = createRepository([
    { id: 101, ownerId: 1, title: 'Cannot sign in', status: 'open' },
    { id: 202, ownerId: 2, title: 'Invoice issue', status: 'open' },
  ]);
  const access = {
    ...repo,
    async findActiveSession(digest, at) {
      return digest === digestToken(token) && at.getTime() === 1000
        ? { id: 1, role: 'user' } : null;
    },
  };
  const app = {
    get(path, options, handler) { registrations.set(`GET ${path}`, { options, handler }); },
    patch(path, options, handler) { registrations.set(`PATCH ${path}`, { options, handler }); },
  };
  registerTicketRoutes(app, { access, now: () => 1000 });
  async function call(method, id, { authorization = `Bearer ${token}`, body } = {}) {
    const { options, handler } = registrations.get(`${method} /tickets/:id${method === 'PATCH' ? '/title' : ''}`);
    const request = { params: { id }, headers: { authorization }, body };
    const reply = {
      statusCode: 200, sent: false, headers: {}, body: undefined,
      header(key, value) { this.headers[key.toLowerCase()] = value; return this; },
      code(status) { this.statusCode = status; return this; },
      send(value) { this.sent = true; this.body = value; return this; },
    };
    await options.onRequest(request, reply);
    if (!reply.sent) await handler(request, reply);
    return reply;
  }
  return { call, repo, registrations };
}

test('a verified owner may read their own ticket and gets a public projection', async () => {
  const { call, registrations } = fixture();
  assert.equal(registrations.size, 2);
  const result = await call('GET', '101');
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.deepEqual(result.body, { id: 101, title: 'Cannot sign in', status: 'open' });
});

test('valid session does not allow cross-owner access or mutation', async () => {
  const { call, repo } = fixture();
  assert.equal((await call('GET', '202')).statusCode, 404);
  assert.equal((await call('PATCH', '202', { body: { title: 'Stolen' } })).statusCode, 404);
  assert.equal(repo.snapshot()[1].title, 'Invoice issue');
});

test('missing and forged sessions are rejected before repository access', async () => {
  const { call } = fixture();
  assert.equal((await call('GET', '101', { authorization: '' })).statusCode, 401);
  assert.equal((await call('GET', '101', { authorization: `Bearer ${'b'.repeat(64)}` })).statusCode, 401);
});

test('validated IDs and titles are required and successful changes are returned', async () => {
  const { call, repo } = fixture();
  assert.equal((await call('GET', 'not-a-number')).statusCode, 400);
  assert.equal((await call('GET', '9007199254740992')).statusCode, 400);
  assert.equal((await call('PATCH', '101', { body: { title: ' x ' } })).statusCode, 400);
  assert.equal((await call('PATCH', '101', { body: { title: 'Login fixed' } })).statusCode, 200);
  assert.equal(repo.snapshot()[0].title, 'Login fixed');
});

// The SQL fixture declares id as PostgreSQL integer (int4), not bigint.
// A 2^31 ID must be rejected at the HTTP boundary, not sent to a pg query.
test('ticket ID validation respects the PostgreSQL int4 boundary', async () => {
  const { call } = fixture();
  assert.equal((await call('GET', '2147483647')).statusCode, 404, 'maximum int4 is a valid ID, but absent');
  assert.equal((await call('GET', '2147483648')).statusCode, 400);
  assert.equal((await call('PATCH', '2147483648', { body: { title: 'Valid title' } })).statusCode, 400);
});
test('service rejects int4 overflow before asking its repository', async () => {
  const shouldNotCall = {
    async findVisible() { throw new Error('overflow ID reached repository read'); },
    async renameVisible() { throw new Error('overflow ID reached repository write'); },
  };
  const principal = { id: 1, role: 'user' };
  assert.deepEqual(await readTicket(shouldNotCall, principal, 2147483648), { kind: 'invalid' });
  assert.deepEqual(await renameTicket(shouldNotCall, principal, 2147483648, 'Valid title'), { kind: 'invalid' });
});
