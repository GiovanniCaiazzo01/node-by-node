import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createTicket, listTickets, getTicket, editTicket, deleteTicket } from './service.mjs';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs ./my-repository.mjs');
  process.exit(2);
}

const alice = { id: 1, role: 'user' };
const bob = { id: 2, role: 'user' };
const seed = [
  { id: 101, ownerId: 1, title: 'Login trouble', description: 'Cannot access account', status: 'open', internalNote: 'private A' },
  { id: 202, ownerId: 2, title: 'Billing issue', description: 'Invoice missing', status: 'in_progress', internalNote: 'private B' },
];

try {
  const candidate = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof candidate.createRepository, 'function', 'Export createRepository(seed)');
  const repo = candidate.createRepository(seed);
  assert.equal((await getTicket(repo, alice, 202)).kind, 'not_found', 'Cross-owner read must be hidden');
  const before = JSON.stringify(repo.snapshot());
  assert.equal((await editTicket(repo, alice, 202, { title: 'Hijacked' })).kind, 'not_found', 'Cross-owner edit must fail');
  assert.equal((await deleteTicket(repo, alice, 202)).kind, 'not_found', 'Cross-owner delete must fail');
  assert.equal(JSON.stringify(repo.snapshot()), before, 'Denied writes must leave state unchanged');
  assert.deepEqual((await listTickets(repo, alice)).tickets.map((t) => t.id), [101], 'List must be owner-scoped');
  assert.equal((await getTicket(repo, alice, 101)).ticket.internalNote, undefined, 'Never expose internal fields');
  assert.equal((await getTicket(repo, null, 101)).kind, 'unauthenticated');
  assert.equal((await getTicket(repo, alice, 0)).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 101, { ownerId: 2 })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 101, { status: 'resolved' })).kind, 'invalid');
  assert.equal((await editTicket(repo, alice, 101, {})).kind, 'invalid');
  const created = await createTicket(repo, alice, { title: ' Mobile login ', description: ' Login fails on tablet ' });
  assert.equal(created.kind, 'created');
  assert.equal(created.ticket.status, 'open');
  assert.equal(created.ticket.title, 'Mobile login');
  assert.deepEqual((await listTickets(repo, bob)).tickets.map((t) => t.id), [202]);
  assert.equal((await createTicket(repo, alice, { ownerId: 2, title: 'Bad', description: 'Bad owner' })).kind, 'invalid');
  const changed = await editTicket(repo, alice, created.ticket.id, { description: 'Reproduced on desktop' });
  assert.equal(changed.ticket.title, 'Mobile login', 'PATCH must preserve omitted fields');
  assert.equal(changed.ticket.description, 'Reproduced on desktop');
  assert.equal((await deleteTicket(repo, alice, created.ticket.id)).kind, 'deleted');
  assert.equal((await getTicket(repo, alice, created.ticket.id)).kind, 'not_found');
  assert.equal((await deleteTicket(repo, alice, created.ticket.id)).kind, 'not_found');
  assert.equal(seed[0].title, 'Login trouble', 'Input seed must stay unchanged');
  console.log('PASS: owner-scoped CRUD and negative cases');
} catch (error) {
  console.error('FAIL:', error?.message ?? String(error));
  process.exitCode = 1;
}
