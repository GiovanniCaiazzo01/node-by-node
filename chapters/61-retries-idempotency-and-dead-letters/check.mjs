import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { PermanentNoticeError } from './notice.mjs';

const filename = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-z0-9][a-z0-9._-]*\.mjs$/.test(filename) || filename === 'check.mjs') {
  console.error('Usage: node check.mjs candidate.mjs (file in this chapter directory)');
  process.exit(2);
}
const currentDir = dirname(fileURLToPath(import.meta.url));
try {
  const module = await import(pathToFileURL(resolve(currentDir, filename)).href);
  assert.equal(typeof module.createNoticeProcessor, 'function', 'export createNoticeProcessor(send)');
  const calls = [];
  const processNotice = module.createNoticeProcessor(async (data, options) => {
    calls.push({ data, options });
  });
  const job = eventId => ({ name: 'ticket-status-email',
    data: { eventId, ownerId: 7, ticketId: 12, status: 'resolved' } });
  const accepted = await processNotice(job('evt-00000001'));
  assert.deepEqual(calls[0]?.data, { ownerId: 7, ticketId: 12, status: 'resolved' }, 'only public fields reach sender');
  assert.equal(calls[0]?.options?.idempotencyKey, 'evt-00000001', 'idempotency key must equal the event ID');
  assert.deepEqual(accepted, { acceptedBySender: true }, 'return the sender acknowledgement');
  await processNotice(job('evt-00000001'));
  assert.equal(calls[1]?.options?.idempotencyKey, 'evt-00000001', 'retry must preserve the same key');
  await processNotice(job('evt-00000002'));
  assert.equal(calls[2]?.options?.idempotencyKey, 'evt-00000002', 'a distinct event must have a distinct key');
  assert.equal(calls.length, 3, 'each attempt calls the sender once');
  const before = calls.length;
  const valid = job('evt-00000003');
  for (const invalid of [
    { ...valid, name: 'unrelated-job' },
    { ...valid, data: { ...valid.data, internalNote: 'private' } },
    { ...valid, data: { ...valid.data, status: 'bogus' } },
    { ...valid, data: { ...valid.data, ownerId: 0 } },
    { ...valid, data: { ...valid.data, ticketId: 12.5 } },
    job('not-an-event-id'), job('evt-1234567'), job('evt-' + 'a'.repeat(57)), job('evt-ABCDEFGH'),
  ]) {
    await assert.rejects(() => processNotice(invalid), PermanentNoticeError,
      'bad job should fail permanently before calling sender');
  }
  assert.equal(calls.length, before, 'invalid job must not reach sender');
  const failure = new Error('gateway unavailable');
  const failing = module.createNoticeProcessor(async () => { throw failure; });
  await assert.rejects(() => failing(job('evt-00000004')), error => error === failure,
    'transient sender failure must reach the queue');

  let acknowledge;
  const acknowledgement = new Promise(resolve => { acknowledge = resolve; });
  const delayed = module.createNoticeProcessor(() => acknowledgement);
  const pending = delayed(job('evt-00000005'));
  const settled = pending.then(() => true, () => true);
  const settledEarly = await Promise.race([settled, nextTurn(false)]);
  acknowledge();
  assert.equal(settledEarly, false, 'wait for the sender before reporting success');
  assert.deepEqual(await pending, { acceptedBySender: true });
  console.log('PASS: stable per-event keys, minimal payload, permanent errors, propagated failures');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
