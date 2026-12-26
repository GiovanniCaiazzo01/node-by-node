import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { drainRejectedFile } from './drain-rejected-file.mjs';

test('a rejected file stream is fully consumed before returning', async () => {
  let produced = 0;
  async function* source() {
    for (let i = 0; i < 3; i += 1) {
      produced += 1;
      yield Buffer.alloc(1024);
    }
  }
  const file = Readable.from(source());
  await drainRejectedFile(file);
  assert.equal(produced, 3);
  assert.equal(file.readableEnded, true);
});

test('file stream errors are not concealed by draining', async () => {
  async function* source() {
    yield Buffer.from('prefix');
    throw new Error('upload transport broke');
  }
  await assert.rejects(drainRejectedFile(Readable.from(source())), /upload transport broke/);
});

test('invalid stream input is not silently accepted', async () => {
  await assert.rejects(drainRejectedFile(null), /readable file stream/);
});
