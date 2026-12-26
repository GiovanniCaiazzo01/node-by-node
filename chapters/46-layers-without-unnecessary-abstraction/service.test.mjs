import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove } from './policy.mjs';
import { createTicketService } from './service.mjs';
import { makeMemoryRepository } from './memory-repository.mjs';

test('policy permits only forward moves', () => {
  assert.equal(canMove('open', 'in_progress'), true);
  assert.equal(canMove('in_progress', 'resolved'), true);
  for (const [from, to] of [['open', 'resolved'], ['resolved', 'open'], ['open', 'open']]) {
    assert.equal(canMove(from, to), false);
  }
});

test('service changes state through repository without HTTP', async () => {
  const repository = makeMemoryRepository();
  const service = createTicketService(repository);
  assert.equal((await service.changeStatus(101, 'in_progress')).kind, 'updated');
  assert.equal((await repository.load(101)).status, 'in_progress');
  assert.equal((await service.changeStatus(101, 'resolved')).kind, 'updated');
});

test('invalid transition does not write', async () => {
  let writes = 0;
  const repository = {
    async load() { return { id: 7, title: 'Example', status: 'open' }; },
    async compareAndSetStatus() { writes++; throw new Error('should not write'); }
  };
  assert.deepEqual(await createTicketService(repository).changeStatus(7, 'resolved'), { kind: 'conflict' });
  assert.equal(writes, 0);
});

test('missing and invalid requests have distinct results', async () => {
  const service = createTicketService(makeMemoryRepository());
  assert.equal((await service.changeStatus(999, 'in_progress')).kind, 'not_found');
  assert.equal((await service.changeStatus(0, 'in_progress')).kind, 'invalid_input');
  assert.equal((await service.changeStatus(101, 'unknown')).kind, 'invalid_input');
});

test('a stale conditional write becomes a conflict', async () => {
  const service = createTicketService({
    async load() { return { id: 101, title: 'Printer offline', status: 'open' }; },
    async compareAndSetStatus() { return null; }
  });
  assert.deepEqual(await service.changeStatus(101, 'in_progress'), { kind: 'conflict' });
});

test('two memory repositories have independent state', async () => {
  const first = makeMemoryRepository();
  const second = makeMemoryRepository();
  await createTicketService(first).changeStatus(101, 'in_progress');
  assert.equal((await second.load(101)).status, 'open');
});
