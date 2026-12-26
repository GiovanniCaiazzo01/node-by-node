import assert from 'node:assert/strict';
import { resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMemoryDatabase } from './outbox.mjs';

if (process.argv.length !== 3 || !/^[\w-]+\.mjs$/.test(process.argv[2]) ||
    basename(process.argv[2]) !== process.argv[2]) {
  console.error('Usage: node check.mjs solution.mjs');
  process.exit(2);
}

try {
  const candidate = await import(pathToFileURL(resolve(import.meta.dirname, process.argv[2])).href);
  assert.equal(typeof candidate.createWriter, 'function', 'export createWriter(db)');
  const change = { ownerId: 7, ticketId: 12, status: 'resolved' };
  const good = createMemoryDatabase();
  let transactions = 0;
  const eventId = candidate.createWriter({
    transaction(work) {
      transactions++;
      return good.transaction(work);
    },
  })(change);
  assert.equal(transactions, 1, 'update the ticket and insert its intent in one transaction');
  assert.equal(good.readTicket(12).status, 'resolved');
  assert.deepEqual(good.pending(), [{ ...change, eventId, published: false }]);

  const failed = createMemoryDatabase({ failOnIntent: true });
  assert.throws(() => candidate.createWriter(failed)(change), Error, 'report a failed outbox insert');
  assert.equal(failed.readTicket(12).status, 'open', 'failed outbox insert must roll back ticket change');
  assert.deepEqual(failed.allIntents(), [], 'failed outbox insert must leave no intent');

  for (const [label, invalid] of [
    ['wrong owner', { ...change, ownerId: 8 }],
    ['invalid status', { ...change, status: 'invalid' }],
  ]) {
    const db = createMemoryDatabase();
    assert.throws(() => candidate.createWriter(db)(invalid), Error, `reject ${label}`);
    assert.deepEqual(db.readTicket(12), { id: 12, ownerId: 7, status: 'open' }, `leave the ticket unchanged for ${label}`);
    assert.deepEqual(db.allIntents(), [], `leave no intent for ${label}`);
  }
  console.log('PASS: ticket and intent share one commit or rollback; invalid changes leave both unchanged');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
