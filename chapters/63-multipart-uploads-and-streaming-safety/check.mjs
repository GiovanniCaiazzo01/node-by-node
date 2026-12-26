import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eb8AAAAASUVORK5CYII=', 'base64');
const run = (chunks) => Readable.from(chunks);
try {
  const { inspectPngFile } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof inspectPngFile, 'function', 'export inspectPngFile(source, options)');

  const valid = await inspectPngFile(
    run([png.subarray(0, 2), png.subarray(2, 15), png.subarray(15)]), { maxBytes: png.length },
  );
  assert.deepEqual(valid, { bytes: png.length, width: 1, height: 1 }, 'must inspect split header and count bytes');

  for (const [label, offset, value] of [
    ['invalid signature', 0, 0],
    ['incorrect IHDR length', 8, 12],
    ['missing IHDR marker', 12, 0],
    ['zero width', 16, 0],
    ['width above 2048', 16, 2049],
    ['height above 2048', 20, 2049],
  ]) {
    const invalid = Buffer.from(png);
    invalid.writeUInt32BE(value, offset);
    await assert.rejects(() => inspectPngFile(run([invalid])), Error, label);
  }
  const tooManyPixels = Buffer.from(png);
  tooManyPixels.writeUInt32BE(2048, 16);
  tooManyPixels.writeUInt32BE(2048, 20);
  await assert.rejects(() => inspectPngFile(run([tooManyPixels])), Error, 'reject more than four million pixels');
  await assert.rejects(() => inspectPngFile(run([png.subarray(0, 23)])), Error, 'reject a partial header');
  await assert.rejects(
    () => inspectPngFile(run([png, Buffer.alloc(1)]), { maxBytes: png.length }),
    error => error instanceof Error && error.message.trim() !== '',
    'reject a file one byte over the budget with a non-empty error message',
  );

  const sourceError = new Error('test stream failed');
  async function* broken() {
    yield png.subarray(0, 8);
    throw sourceError;
  }
  await assert.rejects(
    () => inspectPngFile(Readable.from(broken())), error => error === sourceError, 'propagate the source error',
  );

  const controller = new AbortController();
  async function* interrupted() {
    yield png.subarray(0, 8);
    controller.abort();
    yield png.subarray(8);
  }
  await assert.rejects(
    () => inspectPngFile(Readable.from(interrupted()), { signal: controller.signal }),
    Error, 'reject when the signal is aborted during the read',
  );
  console.log('PASS: split chunks, byte cap, PNG header, dimensions, truncation, source errors and cancellation');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
