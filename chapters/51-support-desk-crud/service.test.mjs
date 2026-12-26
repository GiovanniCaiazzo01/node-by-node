import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from './memory.mjs';
import { createTicket, listTickets, getTicket, editTicket, deleteTicket } from './service.mjs';

const alice = { id: 1, role: 'user' };
const bob = { id: 2, role: 'user' };
const fixture = () => createRepository([
  { id: 1, ownerId: 1, title: 'Cannot log in', description: 'Fails every time', status: 'open', internalNote: 'secret' },
  { id: 2, ownerId: 2, title: 'Missing invoice', description: 'Invoice not found', status: 'open', internalNote: 'secret' },
]);

test('create sets owner and status from trusted server data, not input', async () => {
  const repo = fixture();
  const result = await createTicket(repo, alice, { title: ' Payment failed ', description: ' Card rejected ' });
  assert.equal(result.kind, 'created');
  assert.deepEqual(result.ticket, { id: 3, title: 'Payment failed', description: 'Card rejected', status: 'open' });
  assert.equal(repo.snapshot().find((row) => row.id === 3).ownerId, 1);
});
test('list returns only own tickets, ordered by ID and without internals', async () => {
  const repo = fixture();
  await createTicket(repo, alice, { title: 'Second issue', description: 'Cannot view history' });
  assert.deepEqual((await listTickets(repo, alice)).tickets.map((row) => row.id), [1, 3]);
  assert.deepEqual((await listTickets(repo, bob)).tickets.map((row) => row.id), [2]);
  assert.equal((await listTickets(repo, alice)).tickets[0].internalNote, undefined);
});
test('read conceals both missing and another owner tickets', async () => {
  const repo = fixture();
  assert.equal((await getTicket(repo, alice, 2)).kind, 'not_found');
  assert.equal((await getTicket(repo, alice, 999)).kind, 'not_found');
  assert.equal((await getTicket(repo, alice, 1)).kind, 'ok');
});
test('patch changes only present allowed fields', async () => {
  const repo = fixture();
  const result = await editTicket(repo, alice, 1, { description: ' Updated description ' });
  assert.equal(result.ticket.description, 'Updated description');
  assert.equal(result.ticket.title, 'Cannot log in');
  assert.equal(result.ticket.status, 'open');
});
test('create and patch reject unknown or empty fields', async () => {
  const repo = fixture();
  assert.equal((await createTicket(repo, alice, { title: 'Valid', description: 'Valid', ownerId: 2 })).kind, 'invalid');
  assert.equal((await createTicket(repo, alice, { title: '  ', description: 'Valid' })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 1, { status: 'resolved' })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 1, {})).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 1, { description: null })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 1, { title: 'x'.repeat(81) })).kind, 'invalid');
});
test('cross-owner edits and deletes leave records untouched', async () => {
  const repo = fixture();
  const before = repo.snapshot();
  assert.equal((await editTicket(repo, alice, 2, { title: 'Hijack' })).kind, 'not_found');
  assert.equal((await deleteTicket(repo, alice, 2)).kind, 'not_found');
  assert.deepEqual(repo.snapshot(), before);
});
test('delete removes only the owner row and reports subsequent absence', async () => {
  const repo = fixture();
  assert.equal((await deleteTicket(repo, alice, 1)).kind, 'deleted');
  assert.equal((await deleteTicket(repo, alice, 1)).kind, 'not_found');
  assert.equal((await getTicket(repo, bob, 2)).kind, 'ok');
});
test('missing or malformed principals cannot access a repository', async () => {
  const repo = fixture();
  assert.equal((await listTickets(repo, null)).kind, 'unauthenticated');
  assert.equal((await getTicket(repo, { id: 1, role: 'superadmin' }, 1)).kind, 'unauthenticated');
  assert.equal((await createTicket(repo, { id: -1, role: 'user' }, { title: 'Valid', description: 'Valid' })).kind, 'unauthenticated');
  assert.equal((await getTicket(repo, alice, 1.4)).kind, 'invalid');
});
test('copied results and original seed cannot mutate stored rows', async () => {
  const seed = [{ id: 1, ownerId: 1, title: 'Original title', description: 'Original detail', status: 'open' }];
  const repo = createRepository(seed);
  seed[0].title = 'Changed by caller';
  const row = await repo.findOwned(1, 1);
  row.title = 'Changed result';
  assert.equal((await repo.findOwned(1, 1)).title, 'Original title');
});
test('admin uses own-tickets CRUD here; shared queue is chapter 52', async () => {
  const repo = fixture();
  const admin = { id: 9, role: 'admin' };
  assert.deepEqual((await listTickets(repo, admin)).tickets, []);
  assert.equal((await getTicket(repo, admin, 2)).kind, 'not_found');
});

test('service rejects PostgreSQL integer overflow for all ticket actions', async () => {
  const repo = fixture();
  const outOfRange = 2_147_483_648;
  assert.equal((await getTicket(repo, alice, outOfRange)).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, outOfRange, { title: 'Changed title' })).kind, 'invalid');
  assert.equal((await deleteTicket(repo, alice, outOfRange)).kind, 'invalid');
  assert.equal((await getTicket(repo, alice, 2_147_483_647)).kind, 'not_found');
});

test('a NUL character is refused before it reaches PostgreSQL', async () => {
  assert.equal((await editTicket(fixture(), alice, 1, { title: 'Bad\0title' })).kind, 'invalid');
});
