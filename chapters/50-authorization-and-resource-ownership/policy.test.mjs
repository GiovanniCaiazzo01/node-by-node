import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from './memory.mjs';
import { trustedPrincipal, readTicket, renameTicket } from './policy.mjs';

const seed = () => [
  { id: 101, ownerId: 1, title: 'Cannot sign in', status: 'open', internalNote: 'not public' },
  { id: 202, ownerId: 2, title: 'Invoice issue', status: 'resolved', internalNote: 'private' },
];
const owner = trustedPrincipal({ id: 1, role: 'user' });
const other = trustedPrincipal({ id: 2, role: 'user' });
const admin = trustedPrincipal({ id: 9, role: 'admin' });

test('owner reads a public projection, not internal fields', async () => {
  assert.deepEqual(await readTicket(createRepository(seed()), owner, 101),
    { kind: 'ok', ticket: { id: 101, title: 'Cannot sign in', status: 'open' } });
});

test('another owner cannot read the ticket', async () => {
  assert.deepEqual(await readTicket(createRepository(seed()), owner, 202), { kind: 'not_found' });
});

test('denied writes do not mutate state', async () => {
  const repo = createRepository(seed());
  assert.deepEqual(await renameTicket(repo, owner, 202, 'Stolen'), { kind: 'not_found' });
  assert.equal((await readTicket(repo, other, 202)).ticket.title, 'Invoice issue');
});

test('admin can read and rename across owners', async () => {
  const repo = createRepository(seed());
  assert.equal((await readTicket(repo, admin, 202)).kind, 'ok');
  assert.equal((await renameTicket(repo, admin, 202, 'Reviewed invoice')).kind, 'ok');
  assert.equal((await readTicket(repo, other, 202)).ticket.title, 'Reviewed invoice');
});

test('owner can rename their own ticket', async () => {
  const repo = createRepository(seed());
  assert.equal((await renameTicket(repo, owner, 101, '  Login fixed  ')).ticket.title, 'Login fixed');
});

test('unauthenticated and unknown roles are denied', async () => {
  const repo = createRepository(seed());
  assert.equal(trustedPrincipal({ id: 1, role: 'root' }), null);
  assert.equal(trustedPrincipal({ id: '1', role: 'admin' }), null);
  assert.deepEqual(await readTicket(repo, null, 101), { kind: 'unauthenticated' });
});

test('invalid identifiers and titles do not reach a write', async () => {
  const repo = createRepository(seed());
  assert.deepEqual(await readTicket(repo, owner, 0), { kind: 'invalid' });
  assert.deepEqual(await renameTicket(repo, owner, 101, ' x '), { kind: 'invalid' });
  assert.equal(repo.snapshot()[0].title, 'Cannot sign in');
});

test('a NUL character is refused before it reaches PostgreSQL', async () => {
  const repo = createRepository(seed());
  assert.deepEqual(await renameTicket(repo, owner, 101, 'Bad\0title'), { kind: 'invalid' });
});
