import test from 'node:test';
import assert from 'node:assert/strict';
import { issueToken } from '../49-login-sessions-and-tokens/tokens.mjs';
import { parseAdminQuery, registerAdminRoutes } from './routes.mjs';

const now = Date.UTC(2026, 10, 13, 9);
const session = issueToken(now);

function mock() {
  const handlers = new Map();
  const repo = {
    async findActiveSession() { return { id: 9, role: 'admin' }; },
    async search() { return { rows: [], hasMore: false }; },
    async changeIfStatus() { return null; },
  };
  const app = {
    get(path, options, handler) { handlers.set(`GET ${path}`, { options, handler }); },
    patch(path, options, handler) { handlers.set(`PATCH ${path}`, { options, handler }); },
  };
  registerAdminRoutes(app, { repository: repo, now: () => now });
  return { handlers, repo };
}
function reply() {
  return {
    statusCode: 200, headers: {}, payload: undefined,
    header(key, value) { this.headers[key.toLowerCase()] = value; return this; },
    code(status) { this.statusCode = status; return this; },
    send(value) { this.payload = value; return this; },
  };
}

test('parses strict decimal query numbers and rejects extra keys', () => {
  assert.deepEqual(parseAdminQuery({ limit: '2', after: '101', q: '100%' }),
    { q: '100%', after: 101, limit: 2 });
  for (const invalid of [{ limit: 2 }, { after: '00' }, { limit: '1.5' },
    { after: '2147483648' }, { ownerId: '1' }, { q: ['x', 'y'] }]) {
    const result = parseAdminQuery(invalid);
    // The service, rather than the parser, rejects invalid search text.
    if (Object.hasOwn(invalid, 'q')) assert.deepEqual(result, { q: invalid.q });
    else assert.equal(result, null);
  }
});

test('registers authenticated routes and hides data on an invalid token', async () => {
  const { handlers, repo } = mock();
  assert.equal(handlers.size, 2);
  const entry = handlers.get('GET /admin/tickets');
  let searched = false;
  repo.search = async () => { searched = true; return { rows: [], hasMore: false }; };
  const req = { headers: {}, query: {} }; const res = reply();
  await entry.options.onRequest(req, res);
  assert.equal(res.statusCode, 401);
  assert.equal(searched, false);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('admin GET returns bounded public tickets from the service', async () => {
  const { handlers, repo } = mock();
  repo.search = async filters => {
    assert.equal(filters.limit, 2);
    return { rows: [{ id: 101, ownerId: 1, title: 'Login', description: 'Fails',
      status: 'open', internalNote: 'private' }], hasMore: false };
  };
  const entry = handlers.get('GET /admin/tickets');
  const req = { headers: { authorization: `Bearer ${session.token}` }, query: { limit: '2' } };
  const res = reply(); await entry.options.onRequest(req, res);
  await entry.handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.payload.tickets[0]).sort(),
    ['description', 'id', 'ownerId', 'status', 'title']);
});

test('PATCH maps missing/stale ticket to 409, not a successful overwrite', async () => {
  const { handlers } = mock();
  const entry = handlers.get('PATCH /admin/tickets/:id/status');
  const req = { headers: { authorization: `Bearer ${session.token}` },
    params: { id: '101' }, body: { expectedStatus: 'open', status: 'in_progress' } };
  const res = reply(); await entry.options.onRequest(req, res);
  await entry.handler(req, res);
  assert.equal(res.statusCode, 409);
});
