import test from 'node:test';
import assert from 'node:assert/strict';
import { createPgRepository } from './sql.mjs';

function fixture(rows = []) {
  const calls = [];
  const repo = createPgRepository({
    async query(sql, values) { calls.push({ sql, values }); return { rows }; },
  });
  return { repo, calls };
}

test('active session resolves an account and its current role by token digest', async () => {
  const { repo, calls } = fixture();
  const now = new Date('2026-11-13T08:00:00Z');
  await repo.findActiveSession('digest', now);
  assert.deepEqual(calls[0].values, ['digest', now]);
  assert.match(calls[0].sql, /JOIN desk_ch51_lab\.accounts/);
  assert.match(calls[0].sql, /s\.expires_at > \$2/);
  assert.match(calls[0].sql, /a\.role/);
});

test('create assigns owner from trusted input and lets PostgreSQL generate id/status', async () => {
  const { repo, calls } = fixture([{ id: 3, title: 'Title', description: 'Detail', status: 'open' }]);
  const ticket = await repo.createOwned(1, { title: 'Title', description: 'Detail' });
  assert.equal(ticket.id, 3);
  assert.deepEqual(calls[0].values, [1, 'Title', 'Detail']);
  assert.match(calls[0].sql, /INSERT INTO desk_ch51_lab\.tickets/);
  assert.doesNotMatch(calls[0].sql, /INSERT INTO[^]*\(.*status.*\)/i);
});

test('list and read filter by owner and return public fields only', async () => {
  const { repo, calls } = fixture();
  await repo.listOwned(2);
  await repo.findOwned(7, 2);
  assert.deepEqual(calls.map(c => c.values), [[2], [7, 2]]);
  assert.match(calls[0].sql, /WHERE owner_id = \$1 ORDER BY id ASC LIMIT 100/);
  assert.match(calls[1].sql, /WHERE id = \$1 AND owner_id = \$2/);
  assert.doesNotMatch(calls[1].sql, /internal_note/);
});

test('partial update and delete constrain owner in the same statement', async () => {
  const { repo, calls } = fixture([]);
  assert.equal(await repo.editOwned(202, 1, { description: 'Changed' }), null);
  assert.equal(await repo.deleteOwned(202, 1), false);
  assert.deepEqual(calls.map(c => c.values), [[202, 1, null, 'Changed'], [202, 1]]);
  assert.match(calls[0].sql, /WHERE id = \$1 AND owner_id = \$2 RETURNING/);
  assert.match(calls[0].sql, /COALESCE\(\$3::text, title\)/);
  assert.match(calls[1].sql, /WHERE id = \$1 AND owner_id = \$2/);
  assert.match(calls[1].sql, /RETURNING id/);
});

test('pool must support queries', () => {
  assert.throws(() => createPgRepository(null), TypeError);
});
