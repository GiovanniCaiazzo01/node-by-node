import test from 'node:test';
import assert from 'node:assert/strict';
import { digestToken } from '../49-login-sessions-and-tokens/tokens.mjs';
import { registerCrudRoutes } from './routes.mjs';

const bearer = 'a'.repeat(64);
function fixture() {
  const handlers = new Map();
  const calls = [];
  const repo = {
    async findActiveSession(digest, at) {
      calls.push('session');
      return digest === digestToken(bearer) && at.getTime() === 1000
        ? { id: 1, role: 'user' } : null;
    },
    async createOwned(ownerId, fields) { calls.push(['create', ownerId]); return { id: 3, ...fields, status: 'open', internalNote: 'secret' }; },
    async listOwned(ownerId) { calls.push(['list', ownerId]); return [{ id: 1, title: 'Issue', description: 'Failure', status: 'open', internalNote: 'secret' }]; },
    async findOwned(id, ownerId) { calls.push(['find', id, ownerId]); return id === 1 ? { id, title: 'Issue', description: 'Failure', status: 'open' } : null; },
    async editOwned(id, ownerId, fields) { calls.push(['edit', id, ownerId]); return id === 1 ? { id, title: fields.title ?? 'Issue', description: fields.description ?? 'Failure', status: 'open' } : null; },
    async deleteOwned(id, ownerId) { calls.push(['delete', id, ownerId]); return id === 1; },
  };
  const app = Object.fromEntries(['get', 'post', 'patch', 'delete'].map(method => [method,
    (path, options, handler) => handlers.set(`${method} ${path}`, { options, handler })]));
  registerCrudRoutes(app, { repo, now: () => 1000 });
  async function request(method, path, { token = bearer, body, id } = {}) {
    const route = handlers.get(`${method} ${path}`);
    assert.ok(route, `Missing ${method} ${path}`);
    const req = { headers: { authorization: token ? `Bearer ${token}` : '' },
      params: { id }, body };
    const reply = { statusCode: 200, body: undefined, sent: false, headers: {},
      header(key, value) { this.headers[key.toLowerCase()] = value; return this; },
      code(status) { this.statusCode = status; return this; },
      send(value) { this.body = value; this.sent = true; return this; },
    };
    await route.options.onRequest(req, reply);
    if (!reply.sent) await route.handler(req, reply);
    return reply;
  }
  return { request, calls, handlers };
}

test('registers all five routes and requires session first', async () => {
  const { request, handlers, calls } = fixture();
  assert.equal(handlers.size, 5);
  assert.equal((await request('get', '/tickets', { token: null })).statusCode, 401);
  assert.deepEqual(calls, []);
  assert.equal((await request('get', '/tickets', { token: '0'.repeat(64) })).statusCode, 401);
  assert.deepEqual(calls, ['session']);
});

test('create and list use account ID from session, not request body', async () => {
  const { request, calls } = fixture();
  const created = await request('post', '/tickets', { body: { title: 'New ticket', description: 'Details here' } });
  assert.equal(created.statusCode, 201);
  assert.deepEqual(Object.keys(created.body).sort(), ['description', 'id', 'status', 'title']);
  assert.deepEqual(calls[1], ['create', 1]);
  const list = await request('get', '/tickets');
  assert.equal(list.statusCode, 200);
  assert.deepEqual(Object.keys(list.body[0]).sort(), ['description', 'id', 'status', 'title']);
  assert.equal(list.headers['cache-control'], 'no-store');
});

test('malformed IDs, forbidden fields and empty PATCH fail before repository calls', async () => {
  const { request, calls } = fixture();
  assert.equal((await request('get', '/tickets/:id', { id: '9007199254740992' })).statusCode, 400);
  assert.equal((await request('get', '/tickets/:id', { id: '2147483648' })).statusCode, 400);
  assert.equal((await request('patch', '/tickets/:id', { id: '1', body: { status: 'resolved' } })).statusCode, 400);
  assert.equal((await request('patch', '/tickets/:id', { id: '1', body: {} })).statusCode, 400);
  assert.equal((await request('post', '/tickets', { body: { title: 'Title', description: 'Detail', ownerId: 2 } })).statusCode, 400);
  assert.equal(calls.some(entry => Array.isArray(entry)), false);
});

test('read, partial update and delete return correct success/absence responses', async () => {
  const { request, calls } = fixture();
  assert.equal((await request('get', '/tickets/:id', { id: '999' })).statusCode, 404);
  assert.equal((await request('get', '/tickets/:id', { id: '1' })).statusCode, 200);
  const patch = await request('patch', '/tickets/:id', { id: '1', body: { description: 'New detail' } });
  assert.equal(patch.statusCode, 200);
  assert.equal(patch.body.title, 'Issue');
  assert.equal((await request('delete', '/tickets/:id', { id: '1' })).statusCode, 204);
  assert.equal((await request('delete', '/tickets/:id', { id: '999' })).statusCode, 404);
  assert.ok(calls.some(entry => Array.isArray(entry) && entry[0] === 'delete' && entry[2] === 1));
});
