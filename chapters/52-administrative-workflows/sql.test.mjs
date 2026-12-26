import test from 'node:test';
import assert from 'node:assert/strict';
import { literalPattern, createPgAdminRepository } from './sql.mjs';

test('escapes percent, underscore and the chosen escape character', () => {
  assert.equal(literalPattern('100%'), '%100!%%');
  assert.equal(literalPattern('a_b'), '%a!_b%');
  assert.equal(literalPattern('urgent!'), '%urgent!!%');
  assert.equal(literalPattern('plain'), '%plain%');
});

test('search uses bound filters, stable ordering and one extra row', async () => {
  const calls = [];
  const repo = createPgAdminRepository({ query: async (sql, values) => {
    calls.push({ sql, values });
    return { rows: [
      { id: 7, ownerId: 1, title: 'One', description: 'A', status: 'open' },
      { id: 8, ownerId: 2, title: 'Two', description: 'B', status: 'open' },
    ] };
  } });
  const result = await repo.search({ status: 'open', q: '100%_!', after: 6, limit: 1 });
  assert.deepEqual(result.rows.map(row => row.id), [7]);
  assert.equal(result.hasMore, true);
  assert.deepEqual(calls[0].values, ['open', '%100!%!_!!%', 6, 2]);
  assert.match(calls[0].sql, /ESCAPE '!'/);
  assert.match(calls[0].sql, /ORDER BY id ASC LIMIT \$4/);
  assert.match(calls[0].sql, /id > \$3/);
});

test('an absent filter binds null instead of splicing SQL', async () => {
  let seen;
  const repo = createPgAdminRepository({ query: async (sql, values) => {
    seen = values;
    return { rows: [] };
  } });
  assert.deepEqual(await repo.search({ limit: 3 }), { rows: [], hasMore: false });
  assert.deepEqual(seen, [null, null, null, 4]);
});

test('status updates bind expected state inside UPDATE and return null on zero rows', async () => {
  const calls = [];
  const repo = createPgAdminRepository({ query: async (sql, values) => {
    calls.push({ sql, values }); return { rows: [] };
  } });
  assert.equal(await repo.changeIfStatus(101, 'open', 'in_progress'), null);
  assert.match(calls[0].sql, /WHERE id = \$1 AND status = \$2 RETURNING/);
  assert.deepEqual(calls[0].values, [101, 'open', 'in_progress']);
});

test('session lookup uses server-side role and expiration', async () => {
  let seen;
  const repo = createPgAdminRepository({ query: async (sql, values) => {
    seen = { sql, values }; return { rows: [{ id: 9, role: 'admin' }] };
  } });
  const at = new Date('2026-11-13T09:00:00.000Z');
  assert.deepEqual(await repo.findActiveSession('abc', at), { id: 9, role: 'admin' });
  assert.match(seen.sql, /a\.role/);
  assert.match(seen.sql, /s\.expires_at > \$2/);
  assert.deepEqual(seen.values, ['abc', at]);
});
