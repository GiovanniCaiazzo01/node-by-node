import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDesk } from './desk-fixture.mjs';
import { createTicket, listTickets, getTicket, editTicket, deleteTicket } from '../51-support-desk-crud/service.mjs';
import { listAdminQueue, changeTicketStatus } from '../52-administrative-workflows/admin.mjs';

// Every test creates its own state. Never depend on another test's mutations.
test('a created ticket is visible to its owner and the shared admin queue', async () => {
  const { repo, alice, admin } = makeDesk();
  const created = await createTicket(repo, alice, { title: 'New request', description: 'Please help me' });
  assert.equal(created.kind, 'created');
  assert.deepEqual((await listTickets(repo, alice)).tickets.map(row => row.id), [10, 12]);
  assert.deepEqual((await listAdminQueue(repo, admin, { limit: 20 })).tickets.map(row => row.id), [10, 11, 12]);
});

test('cross-owner read, edit and delete are denied without changing state', async () => {
  const { repo, bob } = makeDesk();
  const before = repo.snapshot();
  assert.equal((await getTicket(repo, bob, 10)).kind, 'not_found');
  assert.equal((await editTicket(repo, bob, 10, { title: 'Stolen ticket' })).kind, 'not_found');
  assert.equal((await deleteTicket(repo, bob, 10)).kind, 'not_found');
  assert.deepEqual(repo.snapshot(), before);
});

test('forged owner and status input is rejected, not silently applied', async () => {
  const { repo, alice } = makeDesk();
  const before = repo.snapshot();
  assert.equal((await createTicket(repo, alice, {
    title: 'New request', description: 'Please help me', ownerId: 2,
  })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 10, { status: 'resolved' })).kind, 'invalid');
  assert.deepEqual(repo.snapshot(), before);
});

test('a user cannot use administrator operations', async () => {
  const { repo, alice } = makeDesk();
  const before = repo.snapshot();
  assert.equal((await listAdminQueue(repo, alice)).kind, 'forbidden');
  assert.equal((await changeTicketStatus(repo, alice, 10,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'forbidden');
  assert.deepEqual(repo.snapshot(), before);
});

test('admin state changes are visible through the owner service', async () => {
  const { repo, alice, admin } = makeDesk();
  assert.equal((await changeTicketStatus(repo, admin, 10,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'ok');
  assert.equal((await getTicket(repo, alice, 10)).ticket.status, 'in_progress');
});

test('a stale second update is refused and cannot overwrite the first', async () => {
  const { repo, admin } = makeDesk();
  const input = { expectedStatus: 'open', status: 'in_progress' };
  assert.equal((await changeTicketStatus(repo, admin, 10, input)).kind, 'ok');
  assert.equal((await changeTicketStatus(repo, admin, 10, input)).kind, 'conflict');
  assert.equal(repo.snapshot().find(row => row.id === 10).status, 'in_progress');
});

test('both services omit the internal note from public results', async () => {
  const { repo, alice, admin } = makeDesk();
  const own = (await getTicket(repo, alice, 10)).ticket;
  const shared = (await listAdminQueue(repo, admin)).tickets[0];
  assert.equal(own.internalNote, undefined);
  assert.equal(own.ownerId, undefined);
  assert.equal(shared.internalNote, undefined);
  assert.equal(shared.ownerId, 1); // Admin visibility differs by policy.
});

test('missing principal and invalid updates do not mutate the ticket', async () => {
  const { repo, alice } = makeDesk();
  const before = repo.snapshot();
  assert.equal((await getTicket(repo, null, 10)).kind, 'unauthenticated');
  assert.equal((await createTicket(repo, null, { title: 'Request', description: 'Please help' })).kind, 'unauthenticated');
  assert.equal((await editTicket(repo, alice, 10, {})).kind, 'invalid');
  assert.deepEqual(repo.snapshot(), before);
});

test('new fixtures start clean even after a previous one was modified', async () => {
  const first = makeDesk();
  const second = makeDesk();
  await deleteTicket(first.repo, first.alice, 10);
  assert.equal((await getTicket(first.repo, first.alice, 10)).kind, 'not_found');
  assert.equal((await getTicket(second.repo, second.alice, 10)).kind, 'ok');
});
