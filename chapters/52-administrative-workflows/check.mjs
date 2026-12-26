import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listAdminQueue, changeTicketStatus } from './admin.mjs';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs repository-file.mjs');
  process.exit(2);
}

try {
  // The imported module runs in this process; only test files you trust.
  const { createRepository } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof createRepository, 'function');
  const seed = [
    { id: 1, ownerId: 11, title: 'Cannot log in', description: 'Desktop login fails', status: 'open', internalNote: 'private' },
    { id: 2, ownerId: 22, title: 'Upload fails 100%', description: 'Large upload', status: 'open' },
    { id: 3, ownerId: 11, title: 'Slow response', description: 'Latency increased', status: 'in_progress' },
    { id: 4, ownerId: 22, title: 'Printer issue', description: 'Resolved yesterday', status: 'resolved' },
  ];
  const repository = createRepository(seed);
  const admin = { id: 5, role: 'admin' };
  const user = { id: 11, role: 'user' };
  assert.equal((await listAdminQueue(repository, user)).kind, 'forbidden');
  assert.equal((await listAdminQueue(repository, { id: 5, role: 'superadmin' })).kind, 'unauthenticated');
  assert.equal((await listAdminQueue(repository, admin, { limit: 0 })).kind, 'invalid');
  assert.equal((await listAdminQueue(repository, admin, { ownerId: 22 })).kind, 'invalid');
  const first = await listAdminQueue(repository, admin, { limit: 2 });
  assert.deepEqual(first.tickets.map((row) => row.id), [1, 2]);
  assert.equal(first.nextAfter, 2);
  assert.equal(Object.hasOwn(first.tickets[0], 'internalNote'), false);
  const second = await listAdminQueue(repository, admin, { limit: 2, after: first.nextAfter });
  assert.deepEqual(second.tickets.map((row) => row.id), [3, 4]);
  assert.equal(second.nextAfter, null);
  assert.deepEqual((await listAdminQueue(repository, admin, { q: '100%' })).tickets.map((row) => row.id), [2]);
  assert.deepEqual((await listAdminQueue(repository, admin, { status: 'resolved' })).tickets.map((row) => row.id), [4]);
  assert.equal((await changeTicketStatus(repository, user, 1,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'forbidden');
  assert.equal((await changeTicketStatus(repository, admin, 2,
    { expectedStatus: 'open', status: 'resolved' })).kind, 'invalid');
  assert.equal((await changeTicketStatus(repository, admin, 2,
    { expectedStatus: 'open', status: 'in_progress', ownerId: 11 })).kind, 'invalid');
  assert.equal((await changeTicketStatus(repository, admin, 1,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'ok');
  // A second administrator with an old view must not overwrite that change.
  assert.equal((await changeTicketStatus(repository, admin, 1,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'conflict',
  'stale update must conflict');
  assert.equal(repository.snapshot().find((row) => row.id === 1).status, 'in_progress');
  assert.equal((await changeTicketStatus(repository, admin, 1,
    { expectedStatus: 'in_progress', status: 'resolved' })).kind, 'ok');
  assert.equal((await changeTicketStatus(repository, admin, 999,
    { expectedStatus: 'open', status: 'in_progress' })).kind, 'conflict');
  console.log('PASS: admin search, paging, authorization and stale-update safety');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
