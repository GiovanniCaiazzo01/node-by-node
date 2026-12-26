import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { Writable, Readable } from 'node:stream';
import { createCloudinaryStore } from './cloudinary-store.mjs';

test('stream upload requests authenticated, no-overwrite asset', async () => {
  let options;
  const uploader = {
    upload_stream(request, done) {
      options = request;
      let bytes = 0;
      return new Writable({
        write(chunk, _encoding, callback) { bytes += chunk.length; callback(); },
        final(callback) {
          done(null, { public_id: request.public_id, asset_id: 'immutable-1',
            bytes, resource_type: 'image', type: 'authenticated' });
          callback();
        },
      });
    },
    async destroy() { return { result: 'ok' }; },
  };
  const store = createCloudinaryStore(uploader);
  const asset = await store.upload({ source: Readable.from([Buffer.from('abc'), Buffer.from('def')]),
    publicId: 'support-desk/tickets/12/server-1' });
  assert.equal(asset.bytes, 6);
  assert.equal(asset.assetId, 'immutable-1');
  assert.equal(options.type, 'authenticated');
  assert.equal(options.resource_type, 'image');
  assert.equal(options.overwrite, false);
  assert.equal(options.use_filename, false);
});

test('deletion uses same delivery type and checks confirmation', async () => {
  let received;
  const uploader = { upload_stream() {},
    async destroy(id, options) { received = { id, options }; return { result: 'ok' }; } };
  await createCloudinaryStore(uploader).remove({ publicId: 'known-id' });
  assert.equal(received.id, 'known-id');
  assert.deepEqual(received.options, { resource_type: 'image', type: 'authenticated', invalidate: true });
});

test('unconfirmed deletion fails rather than claiming cleanup', async () => {
  const uploader = { upload_stream() {}, async destroy() { return { result: 'unexpected' }; } };
  await assert.rejects(createCloudinaryStore(uploader).remove({ publicId: 'known-id' }), /not confirmed/);
});

// An error callback can arrive while the SDK's Writable is still in _final.
// Awaiting pipeline() first would hang even though the provider has failed.
test('provider failure before writable finish rejects and releases streams', async () => {
  let destination;
  const providerError = new Error('Cloudinary rejected upload');
  const uploader = {
    upload_stream(_options, callback) {
      destination = new Writable({
        write(_chunk, _encoding, done) { done(); },
        final() { callback(providerError); /* SDK did not close its Writable */ },
      });
      return destination;
    },
    async destroy() { return { result: 'ok' }; },
  };
  const source = Readable.from([Buffer.from('prevalidated fixture')]);
  const operation = createCloudinaryStore(uploader).upload({
    source, publicId: 'support-desk/tickets/12/server-2',
  });
  let timeoutId;
  const timedOut = Symbol('provider callback hidden by unfinished stream');
  const observed = await Promise.race([
    operation.then(() => null, error => error),
    new Promise(resolve => { timeoutId = setTimeout(() => resolve(timedOut), 1500); }),
  ]);
  clearTimeout(timeoutId);
  if (observed === timedOut) destination.destroy(); // release the stalled stream
  assert.equal(observed, providerError);
  assert.equal(destination.destroyed, true);
});

test('source read failure rejects even if SDK never calls back', async () => {
  let destination;
  const source = new Readable({
    read() { this.destroy(new Error('staged file unreadable')); },
  });
  const uploader = {
    upload_stream() {
      destination = new Writable({ write(_chunk, _enc, done) { done(); } });
      return destination;
    },
    async destroy() { return { result: 'ok' }; },
  };
  await assert.rejects(createCloudinaryStore(uploader).upload({ source,
    publicId: 'support-desk/tickets/12/server-3' }), /staged file unreadable/);
  assert.equal(destination.destroyed, true);
});


test('a synchronous upload setup error releases the open source file', async t => {
  const source = createReadStream(new URL('./example.mjs', import.meta.url));
  t.after(() => source.destroy());
  await once(source, 'open');
  const closed = once(source, 'close');
  const providerError = new Error('upload setup failed');

  const store = createCloudinaryStore({
    upload_stream() { throw providerError; },
    async destroy() { throw new Error('no asset was created in this fixture'); },
  });
  await assert.rejects(store.upload({
    source, publicId: 'support-desk/tickets/12/server-4',
  }), error => error === providerError);
  assert.equal(source.destroyed, true);
  await closed;
  assert.equal(source.closed, true);
});
