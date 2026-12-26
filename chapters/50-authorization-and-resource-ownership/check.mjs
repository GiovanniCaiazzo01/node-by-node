import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readTicket, renameTicket, trustedPrincipal } from './policy.mjs';

const filename = process.argv[2] ?? 'memory.mjs';
if (process.argv.length > 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(filename)) {
  console.error('Usage: node check.mjs [memory.mjs | your-solution.mjs]');
  process.exitCode = 2;
} else {
  try {
    const directory = dirname(fileURLToPath(import.meta.url));
    const { createRepository } = await import(pathToFileURL(resolve(directory, filename)).href);
    assert.equal(typeof createRepository, 'function', 'Candidate must export createRepository(seed)');
    const repository = createRepository([
      { id: 101, ownerId: 1, title: 'Cannot sign in', status: 'open' },
      { id: 202, ownerId: 2, title: 'Invoice issue', status: 'open' },
    ]);
    const owner = trustedPrincipal({ id: 1, role: 'user' });
    const other = trustedPrincipal({ id: 2, role: 'user' });
    const admin = trustedPrincipal({ id: 9, role: 'admin' });

    assert.equal((await readTicket(repository, owner, 101)).kind, 'ok');
    assert.equal((await readTicket(repository, owner, 202)).kind, 'not_found', 'Cross-owner read leaked a ticket');
    assert.equal((await renameTicket(repository, owner, 202, 'Stolen title')).kind, 'not_found', 'Cross-owner write succeeded');
    assert.equal((await readTicket(repository, other, 202)).ticket.title, 'Invoice issue', 'Denied write changed another owner');
    assert.equal((await readTicket(repository, admin, 202)).kind, 'ok', 'Admin cannot inspect a ticket');
    assert.equal((await renameTicket(repository, admin, 202, 'Reviewed invoice')).kind, 'ok', 'Admin cannot edit');
    assert.equal((await readTicket(repository, other, 202)).ticket.title, 'Reviewed invoice');
    assert.equal((await renameTicket(repository, owner, 101, 'Updated login issue')).kind, 'ok');
    assert.equal((await readTicket(repository, owner, 101)).ticket.title, 'Updated login issue');
    assert.equal((await readTicket(repository, null, 101)).kind, 'unauthenticated');
    assert.equal((await readTicket(repository, owner, -1)).kind, 'invalid');
    assert.equal((await renameTicket(repository, owner, 101, '  ')).kind, 'invalid');
    assert.equal(trustedPrincipal({ id: 3, role: 'superadmin' }), null);
    console.log('PASS: owner scope for reads and writes; admin; invalid actors and inputs');
  } catch (error) {
    console.error('FAIL: authorization contract:', error.message);
    process.exitCode = 1;
  }
}
