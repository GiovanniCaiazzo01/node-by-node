import test from 'node:test';
import assert from 'node:assert/strict';
import { createPgAccess } from './sql.mjs';

function spy() {
  const calls = [];
  const pool = { async query(sql, args) { calls.push({ sql, args }); return { rows: [] }; } };
  return { access: createPgAccess(pool), calls };
}

test('session lookup uses only digest and time; role comes from account table', async () => {
  const { access, calls } = spy();
  const at = new Date('2026-11-13T06:00:00Z');
  await access.findActiveSession('digest', at);
  assert.deepEqual(calls[0].args, ['digest', at]);
  assert.match(calls[0].sql, /JOIN desk_ch50_lab\.accounts/);
  assert.match(calls[0].sql, /a\.role/);
  assert.match(calls[0].sql, /s\.expires_at > \$2/);
});

test('regular-user read and rename both filter the owner in SQL', async () => {
  const { access, calls } = spy();
  await access.findVisible(202, 1, false);
  await access.renameVisible(202, 1, false, 'New title');
  assert.match(calls[0].sql, /WHERE id = \$1 AND owner_id = \$2/);
  assert.deepEqual(calls[0].args, [202, 1]);
  assert.match(calls[1].sql, /WHERE id = \$1 AND owner_id = \$2 RETURNING/);
  assert.deepEqual(calls[1].args, [202, 1, 'New title']);
});

test('admin variant is distinct, parameterized, and used only for exact true', async () => {
  const { access, calls } = spy();
  await access.findVisible(202, 9, true);
  await access.renameVisible(202, 9, true, 'Admin title');
  await access.findVisible(202, 1, 'true');
  assert.deepEqual(calls[0].args, [202]);
  assert.deepEqual(calls[1].args, [202, 'Admin title']);
  assert.doesNotMatch(calls[0].sql, /owner_id =/);
  assert.match(calls[2].sql, /owner_id = \$2/);
});

test('zero rows means no accessible ticket; no extra unscoped lookup', async () => {
  const { access, calls } = spy();
  assert.equal(await access.findVisible(202, 1, false), null);
  assert.equal(await access.renameVisible(202, 1, false, 'Denied'), null);
  assert.equal(calls.length, 2);
});
