import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Readable, Writable } from 'node:stream';
import test from 'node:test';
import pg from 'pg';
import { createCloudinaryStore } from './cloudinary-store.mjs';
import { createPostgresAttachmentRecords } from './postgres-records.mjs';
import { AttachmentCommitUnknownError, CleanupPendingError, createAttachmentWriter } from './workflow.mjs';

const publicId = id => `support-desk/tickets/12/${id}`;

test('persist attachment reconciliation across real PostgreSQL commit outcomes', { timeout: 30000 }, async t => {
  const password = process.env.DESK_PG_PASSWORD;
  assert.ok(password, 'Set DESK_PG_PASSWORD for the disposable PostgreSQL server');
  const config = { host: '127.0.0.1', port: 55432, user: 'desk_local', database: 'support_desk', password,
    ssl: false, max: 2, connectionTimeoutMillis: 2000, statement_timeout: 5000 };
  const pool = new pg.Pool(config);
  const observer = new pg.Pool(config);
  let ownsSchema = false;
  t.after(async () => {
    try {
      if (ownsSchema) {
        await pool.query('DROP SCHEMA desk_ch64_lab CASCADE');
        assert.equal((await observer.query("SELECT to_regnamespace('desk_ch64_lab') AS namespace")).rows[0].namespace, null);
      }
    } finally {
      await Promise.all([pool.end(), observer.end()]);
    }
  });
  await pool.query(await readFile(new URL('./attachment-schema.sql', import.meta.url), 'utf8'));
  ownsSchema = true;
  await pool.query('INSERT INTO desk_ch64_lab.tickets (id, owner_id) VALUES (12, 7)');

  const records = createPostgresAttachmentRecords(pool);
  const inspection = createPostgresAttachmentRecords(observer);
  const objects = new Map();
  const removals = [];
  let candidateAssetId = 'asset-original';
  let failDeletion = false;
  const store = createCloudinaryStore({
    upload_stream(options, callback) {
      assert.equal(options.type, 'authenticated');
      assert.equal(options.overwrite, false);
      let bytes = 0;
      return new Writable({
        write(chunk, _encoding, next) { bytes += chunk.length; next(); },
        async final(next) {
          try {
            assert.equal((await inspection.inspect(options.public_id)).state, 'pending');
            const receipt = { public_id: options.public_id, asset_id: candidateAssetId, resource_type: 'image',
              type: 'authenticated', bytes };
            objects.set(options.public_id, receipt);
            if (options.public_id === publicId('lost-upload-reply')) callback(new Error('fixture lost the upload acknowledgement'));
            else callback(null, receipt);
            next();
          } catch (error) {
            callback(error);
            next(error);
          }
        },
      });
    },
    async destroy(id) {
      assert.equal((await inspection.inspect(id)).state, 'cleanup_required');
      removals.push(id);
      if (failDeletion) throw new Error('fixture delete failed');
      return { result: objects.delete(id) ? 'ok' : 'not found' };
    },
  });

  async function mayAttach(actor, ticketId) {
    const result = await pool.query('SELECT 1 FROM desk_ch64_lab.tickets WHERE id = $1 AND owner_id = $2', [ticketId, actor.id]);
    return result.rowCount === 1;
  }
  function attach(id, adapter = records, actor = { id: 7 }) {
    const writer = createAttachmentWriter({ records: adapter, store, mayAttach, allocateId: () => id });
    return writer({ actor, ticketId: 12, source: Readable.from([Buffer.from('synthetic attachment bytes')]) });
  }

  await assert.rejects(attach('denied', records, { id: 8 }), { statusCode: 403 });
  assert.equal(await inspection.inspect(publicId('denied')), null);
  assert.equal(objects.size, 0);
  assert.equal((await attach('original')).assetId, 'asset-original');
  assert.deepEqual(await inspection.inspect(publicId('original')), { state: 'attached', ticketId: 12, assetId: 'asset-original' });

  candidateAssetId = { invalid: true };
  await assert.rejects(attach('invalid-asset-id'), /Unexpected provider receipt/);
  assert.deepEqual(await inspection.inspect(publicId('invalid-asset-id')), { state: 'pending', ticketId: 12, assetId: null });
  assert.equal(objects.has(publicId('invalid-asset-id')), true);
  assert.deepEqual(removals, [], 'leave a malformed receipt for reconciliation');
  candidateAssetId = 'asset-original';

  // The unique constraint rejects the duplicate asset on a real PostgreSQL connection.
  await assert.rejects(attach('duplicate'), { code: '23505' });
  assert.deepEqual(await inspection.inspect(publicId('duplicate')), { state: 'cleaned', ticketId: 12, assetId: null });
  assert.equal(objects.has(publicId('duplicate')), false);
  assert.equal(objects.has(publicId('original')), true);

  failDeletion = true;
  await assert.rejects(attach('cleanup'), error => error instanceof CleanupPendingError && error.cause.code === '23505');
  assert.deepEqual(await inspection.inspect(publicId('cleanup')), { state: 'cleanup_required', ticketId: 12, assetId: null });
  assert.ok(objects.has(publicId('cleanup')));
  failDeletion = false;
  await store.remove({ publicId: publicId('cleanup') });
  await inspection.markCleaned(publicId('cleanup'));
  assert.equal((await inspection.inspect(publicId('cleanup'))).state, 'cleaned');

  function loseCommitReply(finalCommand) {
    // PostgreSQL executes the chosen final command. The fixture discards the reply at the adapter boundary.
    return createPostgresAttachmentRecords({
      query: (...args) => pool.query(...args),
      async connect() {
        const client = await pool.connect();
        return {
          on: (...args) => client.on(...args),
          removeListener: (...args) => client.removeListener(...args),
          async query(statement, values) {
            if (statement !== 'COMMIT') return client.query(statement, values);
            await client.query(finalCommand);
            throw Object.assign(new Error('fixture lost the commit acknowledgement'), { code: '08007' });
          },
          release(discard) {
            client.release(discard);
            assert.equal(discard, true, 'discard the client with the unknown commit');
          },
        };
      },
    });
  }
  for (const [id, finalCommand, state] of [
    ['lost-after-commit', 'COMMIT', 'attached'], ['lost-before-commit', 'ROLLBACK', 'pending'],
  ]) {
    candidateAssetId = `asset-${id}`;
    await assert.rejects(attach(id, loseCommitReply(finalCommand)), error =>
      error instanceof AttachmentCommitUnknownError && error.publicId === publicId(id) && error.cause.code === '08007');
    assert.deepEqual(await inspection.inspect(publicId(id)), {
      state, ticketId: 12, assetId: state === 'attached' ? candidateAssetId : null,
    });
    assert.equal(objects.has(publicId(id)), true);
  }
  await assert.rejects(inspection.requireCleanup(publicId('lost-after-commit')), /cleanup was not authorized/);
  await assert.rejects(attach('lost-upload-reply'), /fixture lost the upload acknowledgement/);
  assert.deepEqual(await inspection.inspect(publicId('lost-upload-reply')), { state: 'pending', ticketId: 12, assetId: null });
  assert.ok(objects.has(publicId('lost-upload-reply')));
  // The failed request finished, and the second connection confirmed there is no attachment row.
  const abandoned = publicId('lost-before-commit');
  await inspection.requireCleanup(abandoned);
  await store.remove({ publicId: abandoned });
  await inspection.markCleaned(abandoned);
  assert.equal((await inspection.inspect(abandoned)).state, 'cleaned');
  assert.equal(objects.has(abandoned), false);
  assert.deepEqual(removals, [publicId('duplicate'), publicId('cleanup'), publicId('cleanup'), abandoned]);
  t.diagnostic('23505 rejected metadata. Both lost-commit replies preserved the object until inspection, then only the confirmed rollback was cleaned up.');
});
