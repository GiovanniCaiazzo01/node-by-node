import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { inspectPngFile, UploadError } from './solution.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eb8AAAAASUVORK5CYII=', 'base64');
const from = (...chunks) => Readable.from(chunks);

test('a PNG split one byte at a time is counted correctly', async () => {
  const parts = [...png].map((byte) => Buffer.from([byte]));
  assert.deepEqual(await inspectPngFile(from(...parts)), { bytes: png.length, width: 1, height: 1 });
});
test('untrusted text with a claimed PNG type is rejected', async () => {
  await assert.rejects(inspectPngFile(from(Buffer.from('hello'))), /PNG header/);
});
test('a truncated file header is rejected', async () => {
  await assert.rejects(inspectPngFile(from(png.subarray(0, 12))), /PNG header/);
});
test('reject bytes at the limit boundary before collecting payload', async () => {
  await assert.rejects(inspectPngFile(from(png, Buffer.alloc(1)), { maxBytes: png.length }), (error) => error instanceof UploadError && error.statusCode === 413);
});
test('reject image dimensions independently of file bytes', async () => {
  const big = Buffer.from(png);
  big.writeUInt32BE(4000, 16);
  await assert.rejects(inspectPngFile(from(big)), /dimensions/);
});
test('propagate a broken source stream', async () => {
  async function* broken() { yield png.subarray(0, 8); throw new Error('connection stopped'); }
  await assert.rejects(inspectPngFile(Readable.from(broken())), /connection stopped/);
});
test('reject malformed policy limits', async () => {
  await assert.rejects(inspectPngFile(from(png), { maxBytes: 10 }), /maxBytes/);
});
test('respect an already-aborted signal', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(inspectPngFile(from(png), { signal: controller.signal }), (error) => error.name === 'AbortError');
});
