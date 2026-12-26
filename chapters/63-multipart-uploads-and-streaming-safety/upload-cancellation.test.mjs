import assert from 'node:assert/strict';
import { request } from 'node:http';
import { finished } from 'node:stream/promises';
import test from 'node:test';

import { buildUploadApp } from './fastify-route.mjs';

test('cancelling an upload releases its file stream and the next upload succeeds', { timeout: 5000 }, async t => {
  const app = await buildUploadApp({
    getVerifiedActor: async () => ({ id: 7 }),
    mayAttach: async () => true,
  });
  const fileStarted = Promise.withResolvers();
  // Observe the real file handed to the handler without reading its bytes.
  app.addHook('preHandler', async req => {
    const parts = req.parts.bind(req);
    req.parts = async function* () {
      for await (const part of parts()) {
        if (part.type === 'file') fileStarted.resolve(part.file);
        yield part;
      }
    };
  });

  let client;
  t.after(async () => {
    client?.destroy();
    await app.close();
  });
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  const url = new URL('/tickets/12/attachment', address);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eb8AAAAASUVORK5CYII=', 'base64');
  client = request(url, {
    method: 'POST',
    headers: { 'content-type': 'multipart/form-data; boundary=screenshot' },
  });
  const clientClosed = finished(client).catch(error => error);
  client.write('--screenshot\r\nContent-Disposition: form-data; name="attachment"; filename="screenshot.png"\r\n');
  client.write('Content-Type: image/png\r\n\r\n');
  client.write(png);

  const file = await fileStarted.promise;
  assert.equal(file.destroyed, false);
  const fileClosed = finished(file, { cleanup: true });
  client.destroy();
  await assert.rejects(fileClosed, error =>
    ['ECONNRESET', 'ERR_STREAM_PREMATURE_CLOSE', 'FST_MP_PREMATURE_CLOSE'].includes(error.code));
  assert.equal(file.destroyed, true);
  await clientClosed;

  const form = new FormData();
  form.append('attachment', new Blob([png], { type: 'image/png' }), 'screenshot.png');
  const response = await fetch(url, { method: 'POST', body: form, headers: { connection: 'close' } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { inspected: true, bytes: png.length, width: 1, height: 1 });
});
