import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from './memory.mjs';
import { listAdminQueue, changeTicketStatus } from './admin.mjs';

const admin = { id: 9, role: 'admin' };
const user = { id: 1, role: 'user' };
const seed = () => [
  { id: 1, ownerId: 1, title: 'Login fails', description: 'Desktop issue', status: 'open', internalNote: 'do not leak' },
  { id: 2, ownerId: 2, title: 'Upload fails', description: 'Timeout', status: 'open' },
  { id: 3, ownerId: 1, title: 'Printer fails', description: 'Paper jam', status: 'resolved' },
];

test('user cannot list the global queue or change a status', async () => {
  const repository = createRepository(seed());
  assert.equal((await listAdminQueue(repository, user)).kind, 'forbidden');
  assert.equal((await changeTicketStatus(repository, user, 2,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'forbidden');
  assert.equal(repository.snapshot()[1].status, 'open');
});

test('missing or unknown principal is denied before access', async () => {
  assert.equal((await listAdminQueue(createRepository(seed()), null)).kind, 'unauthenticated');
  assert.equal((await listAdminQueue(createRepository(seed()), { id: 9, role: 'owner' })).kind, 'unauthenticated');
});

test('pages have a strict ascending ID order and no duplicates', async () => {
  const repository = createRepository(seed());
  const a = await listAdminQueue(repository, admin, { limit: 2 });
  const b = await listAdminQueue(repository, admin, { limit: 2, after: a.nextAfter });
  assert.deepEqual([...a.tickets, ...b.tickets].map((row) => row.id), [1, 2, 3]);
  assert.equal(b.nextAfter, null);
});

test('status and text filters combine and search treats percent literally', async () => {
  const repository = createRepository([...seed(),
    { id: 4, ownerId: 2, title: '100% complete', description: 'Upload', status: 'resolved' }]);
  assert.deepEqual((await listAdminQueue(repository, admin,
    { status: 'resolved', q: '100%' })).tickets.map((row) => row.id), [4]);
});

test('malformed filters and extra keys are rejected', async () => {
  const repository = createRepository(seed());
  for (const input of [null, [], { limit: 21 }, { after: 0 },
    { status: 'pending' }, { q: '  ' }, { unknown: true }]) {
    assert.equal((await listAdminQueue(repository, admin, input)).kind, 'invalid');
  }
});

test('admin responses omit internal notes and do not expose writable references', async () => {
  const repository = createRepository(seed());
  const result = await listAdminQueue(repository, admin);
  assert.equal(Object.hasOwn(result.tickets[0], 'internalNote'), false);
  result.tickets[0].title = 'overwritten';
  assert.equal(repository.snapshot()[0].title, 'Login fails');
});

test('valid status steps change only the selected ticket', async () => {
  const repository = createRepository(seed());
  assert.equal((await changeTicketStatus(repository, admin, 2,
    { expectedStatus: 'open', status: 'in_progress' })).ticket.status, 'in_progress');
  assert.equal((await changeTicketStatus(repository, admin, 2,
    { expectedStatus: 'in_progress', status: 'resolved' })).ticket.status, 'resolved');
  assert.equal(repository.snapshot()[0].status, 'open');
});

test('stale writers cannot overwrite an earlier transition', async () => {
  const repository = createRepository(seed());
  const a = changeTicketStatus(repository, admin, 1,
    { expectedStatus: 'open', status: 'in_progress' });
  const b = changeTicketStatus(repository, admin, 1,
    { expectedStatus: 'open', status: 'in_progress' });
  assert.deepEqual((await Promise.all([a, b])).map((result) => result.kind), ['ok', 'conflict']);
  assert.equal(repository.snapshot()[0].status, 'in_progress');
});

test('invalid transitions, spoofed fields and missing tickets cannot update', async () => {
  const repository = createRepository(seed());
  for (const change of [{ expectedStatus: 'open', status: 'resolved' },
    { expectedStatus: 'resolved', status: 'open' },
    { expectedStatus: 'open', status: 'in_progress', ownerId: 2 }]) {
    assert.equal((await changeTicketStatus(repository, admin, 1, change)).kind, 'invalid');
  }
  assert.equal((await changeTicketStatus(repository, admin, 999,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'conflict');
  assert.deepEqual(repository.snapshot(), seed());
});

test('the service rejects PostgreSQL integer overflow before querying the repository', async () => {
  let searches = 0;
  let updates = 0;
  const repository = {
    async search() { searches++; return { rows: [], hasMore: false }; },
    async changeIfStatus() { updates++; return null; },
  };
  const change = { expectedStatus: 'open', status: 'in_progress' };
  assert.equal((await listAdminQueue(repository, admin, { after: 2147483648 })).kind, 'invalid');
  assert.equal((await changeTicketStatus(repository, admin, 2147483648, change)).kind, 'invalid');
  assert.equal(searches, 0);
  assert.equal(updates, 0);
  assert.equal((await listAdminQueue(repository, admin, { after: 2147483647 })).kind, 'ok');
  assert.equal((await changeTicketStatus(repository, admin, 2147483647, change)).kind, 'conflict');
  assert.equal(searches, 1);
  assert.equal(updates, 1);
});

test('a NUL character in a search is refused before it reaches PostgreSQL', async () => {
  const repository = { async search() { throw new Error('must not search'); } };
  assert.equal((await listAdminQueue(repository, { id: 9, role: 'admin' }, { q: 'a\0b' })).kind, 'invalid');
});
