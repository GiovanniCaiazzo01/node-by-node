import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}
const saveError = new Error('SQL insert failed');
const cleanupError = new Error('provider cleanup unavailable');

async function scenario(createAttachmentWriter, {
  saveFails = false, cleanupFails = false, allowed = true, ticketId = 12,
  actor = { userId: 7 }, source = Readable.from([Buffer.from('prevalidated fixture')]), receipt = {},
} = {}) {
  const calls = [];
  let inserted;
  const writer = createAttachmentWriter({
    store: {
      async upload({ publicId }) {
        calls.push(['upload', publicId]);
        return { publicId, assetId: 'provider-id', bytes: 68, resourceType: 'image',
          deliveryType: 'authenticated', providerNote: 'not metadata', ...receipt };
      },
      async remove({ publicId }) {
        calls.push(['remove', publicId]);
        if (cleanupFails) throw cleanupError;
      },
    },
    records: { async insert(record) {
      calls.push(['insert', record.publicId]);
      if (saveFails) throw saveError;
      inserted = { ...record };
    } },
    mayAttach: async () => allowed,
    allocateId: () => 'fixture-1',
  });
  let error;
  let result;
  try { result = await writer({ actor, ticketId, source }); } catch (caught) { error = caught; }
  return { result, calls, error, inserted };
}
try {
  const { createAttachmentWriter } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof createAttachmentWriter, 'function', 'export createAttachmentWriter');
  const run = options => scenario(createAttachmentWriter, options);
  const publicId = 'support-desk/tickets/12/fixture-1';
  const expected = { ticketId: 12, publicId, assetId: 'provider-id', bytes: 68,
    resourceType: 'image', deliveryType: 'authenticated' };
  const uploadAndInsert = [['upload', publicId], ['insert', publicId]];
  const withCleanup = [...uploadAndInsert, ['remove', publicId]];
  const happy = await run();
  assert.ifError(happy.error);
  assert.deepEqual(happy.calls, uploadAndInsert, 'use the allocated ID for upload and insert');
  assert.deepEqual(happy.inserted, expected, 'persist only the specified attachment metadata');
  assert.deepEqual({ ...happy.result }, expected, 'return the saved attachment metadata');

  const failed = await run({ saveFails: true });
  assert.deepEqual(failed.calls, withCleanup, 'SQL failure must clean up the newly uploaded asset');
  assert.equal(failed.error, saveError, 'propagate the original insert error');
  const uncertain = await run({ saveFails: true, cleanupFails: true });
  assert.deepEqual(uncertain.calls, withCleanup, 'attempt to remove the same uploaded asset');
  assert.equal(uncertain.error?.publicId, publicId, 'failed cleanup must expose the allocated ID');
  const error = uncertain.error;
  assert.ok(
    (error.cause === saveError && error.cleanupError === cleanupError) ||
      (error instanceof AggregateError && error.errors.includes(saveError) && error.errors.includes(cleanupError)),
    'expose both original errors when cleanup is incomplete',
  );

  for (const [label, options] of [
    ['denied actor', { allowed: false }], ['missing actor', { actor: null }],
    ['nonstream source', { source: 'fixture bytes' }], ['zero ticket ID', { ticketId: 0 }],
    ['out-of-range ticket ID', { ticketId: 2_147_483_648 }],
  ]) {
    const rejected = await run(options);
    assert.ok(rejected.error instanceof Error, `reject ${label}`);
    assert.deepEqual(rejected.calls, [], `reject ${label} before upload or insert`);
  }

  for (const receipt of [
    { publicId: 'unexpected-id' },
    { resourceType: 'video' },
    { deliveryType: 'upload' },
    { assetId: {} },
    { assetId: '   ' },
    { bytes: 0 },
    { bytes: 1.5 },
  ]) {
    const rejected = await run({ receipt });
    assert.ok(rejected.error instanceof Error, 'reject an unexpected provider receipt');
    assert.deepEqual(rejected.calls, [['upload', publicId]], 'leave an unexpected receipt for reconciliation');
  }
  const boundary = await run({ ticketId: 2_147_483_647 });
  assert.ifError(boundary.error);
  assert.equal(boundary.result?.ticketId, 2_147_483_647, 'accept the maximum PostgreSQL integer ticket ID');
  assert.equal(boundary.inserted?.ticketId, 2_147_483_647, 'persist the maximum PostgreSQL integer ticket ID');
  console.log('PASS: ID boundary, authorization, metadata, compensation and uncertain cleanup');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
