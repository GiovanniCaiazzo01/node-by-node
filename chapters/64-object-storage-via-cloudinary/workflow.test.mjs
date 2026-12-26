import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createAttachmentWriter, CleanupPendingError } from './workflow.mjs';

function setup({ allowed = true, saveFails = false, cleanupFails = false, uploadFails = false } = {}) {
  const calls = [];
  const store = {
    async upload({ publicId }) {
      calls.push(['upload', publicId]);
      if (uploadFails) throw new Error('provider unavailable');
      return { publicId, assetId: 'immutable-asset', bytes: 68,
        resourceType: 'image', deliveryType: 'authenticated' };
    },
    async remove({ publicId }) {
      calls.push(['remove', publicId]);
      if (cleanupFails) throw new Error('cleanup unavailable');
    },
  };
  const writer = createAttachmentWriter({ store,
    records: { async insert(record) {
      calls.push(['insert', record.publicId]);
      if (saveFails) throw new Error('database unavailable');
    } },
    mayAttach: async () => allowed,
    allocateId: () => 'generated-1',
  });
  const input = { actor: { userId: 7 }, ticketId: 12,
    source: Readable.from([Buffer.from('valid staged image')]) };
  return { writer, input, calls };
}

test('persist metadata after authenticated provider upload', async () => {
  const { writer, input, calls } = setup();
  const record = await writer(input);
  assert.equal(record.assetId, 'immutable-asset');
  assert.equal(record.deliveryType, 'authenticated');
  assert.deepEqual(calls.map(([kind]) => kind), ['upload', 'insert']);
});

test('deny unauthorized ticket before provider upload', async () => {
  const { writer, input, calls } = setup({ allowed: false });
  await assert.rejects(writer(input), { statusCode: 403 });
  assert.equal(input.source.destroyed, true);
  assert.deepEqual(calls, []);
});

test('release the staged stream when recording the operation fails', async () => {
  const error = new Error('database unavailable during preparation');
  const source = Readable.from(['validated content']);
  const writer = createAttachmentWriter({
    records: { async prepare() { throw error; }, insert() { assert.fail('must not insert'); } },
    store: { upload() { assert.fail('must not upload'); }, remove() { assert.fail('must not delete'); } },
    mayAttach: async () => true,
  });
  await assert.rejects(writer({ actor: { id: 7 }, ticketId: 12, source }), (caught) => caught === error);
  assert.equal(source.destroyed, true);
});

test('reject missing authentication and bad ticket IDs', async () => {
  const { writer, input, calls } = setup();
  await assert.rejects(writer({ ...input, actor: null }), { statusCode: 401 });
  await assert.rejects(writer({ ...input, ticketId: 0 }), { statusCode: 400 });
  assert.deepEqual(calls, []);
});

test('ticket IDs match the PostgreSQL integer range before authorization', async () => {
  const denied = setup({ allowed: false });
  await assert.rejects(denied.writer({ ...denied.input, ticketId: 2_147_483_648 }),
    { statusCode: 400 });
  assert.deepEqual(denied.calls, []);

  const permitted = setup();
  const saved = await permitted.writer({ ...permitted.input, ticketId: 2_147_483_647 });
  assert.equal(saved.ticketId, 2_147_483_647);
  assert.deepEqual(permitted.calls.map(([kind]) => kind), ['upload', 'insert']);
});

test('database failure triggers deletion of this newly allocated asset', async () => {
  const { writer, input, calls } = setup({ saveFails: true });
  await assert.rejects(writer(input), /database unavailable/);
  assert.deepEqual(calls.map(([kind]) => kind), ['upload', 'insert', 'remove']);
  assert.equal(calls[0][1], calls[2][1]);
});

test('failed cleanup preserves uncertain asset ID for reconciliation', async () => {
  const { writer, input } = setup({ saveFails: true, cleanupFails: true });
  await assert.rejects(writer(input), (error) => error instanceof CleanupPendingError &&
    error.publicId === 'support-desk/tickets/12/generated-1' &&
    error.cause.message === 'database unavailable' &&
    error.cleanupError.message === 'cleanup unavailable');
});

test('provider failure does not insert metadata', async () => {
  const { writer, input, calls } = setup({ uploadFails: true });
  await assert.rejects(writer(input), /provider unavailable/);
  assert.deepEqual(calls.map(([kind]) => kind), ['upload']);
});

test('reject untrusted source and invalid generated ID', async () => {
  const { writer, input, calls } = setup();
  await assert.rejects(writer({ ...input, source: 'screenshot.png' }), { statusCode: 400 });
  const bad = createAttachmentWriter({ store: { upload() {}, remove() {} },
    records: { insert() {} }, mayAttach: async () => true,
    allocateId: () => '../../other-user' });
  await assert.rejects(bad(input), /Server-generated attachment ID/);
  assert.deepEqual(calls, []);
});
