import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const answer = process.argv[2]
  ? pathToFileURL(path.resolve(process.argv[2]))
  : new URL('./solution.js', import.meta.url);
const { encodeNote, decodeNote } = await import(answer.href);

const invalid = (fn, kind) => assert.throws(fn, kind);

test('ASCII note has a two-byte big-endian length prefix', () => {
  const frame = encodeNote('ok');
  assert.ok(Buffer.isBuffer(frame));
  assert.equal(frame.toString('hex'), '00026f6b');
  assert.equal(frame.length, 4);
});

test('multibyte UTF-8 length is measured in bytes, not JS code units', () => {
  const frame = encodeNote('€🔧');
  assert.equal(frame.readUInt16BE(0), 7);
  assert.equal(frame.toString('hex'), '0007e282acf09f94a7');
  assert.equal(decodeNote(frame), '€🔧');
});

test('preserves ordinary newlines, punctuation and non-ASCII text', () => {
  const note = 'Café\nTicket #42: 🔧';
  assert.equal(decodeNote(encodeNote(note)), note);
});

test('accepts exactly 64 UTF-8 bytes', () => {
  const frame = encodeNote('x'.repeat(61) + '€');
  assert.equal(frame.length, 66);
  assert.equal(decodeNote(frame), 'x'.repeat(61) + '€');
});

test('rejects 65-byte text even when string.length is below 64', () => {
  invalid(() => encodeNote('x'.repeat(62) + '€'), RangeError);
  invalid(() => encodeNote('🔧'.repeat(17)), RangeError);
});

test('rejects missing, non-string and whitespace-only notes', () => {
  for (const note of [undefined, null, 5, {}, '', ' \n\t']) {
    invalid(() => encodeNote(note), TypeError);
  }
});

test('requires a Buffer when decoding', () => {
  for (const value of [null, '00026f6b', new Uint8Array([0, 1, 120]), []]) {
    invalid(() => decodeNote(value), TypeError);
  }
});

test('rejects missing or incomplete two-byte prefix', () => {
  for (const frame of [Buffer.alloc(0), Buffer.from([0])]) {
    invalid(() => decodeNote(frame), RangeError);
  }
});

test('rejects zero and oversized declared payload lengths', () => {
  for (const frame of [Buffer.from([0, 0]), Buffer.from([0, 65]), Buffer.from([255, 255])]) {
    invalid(() => decodeNote(frame), RangeError);
  }
});

test('rejects a frame whose payload is shorter than advertised', () => {
  invalid(() => decodeNote(Buffer.from([0, 3, 0x61, 0x62])), RangeError);
  invalid(() => decodeNote(encodeNote('€').subarray(0, 4)), RangeError);
});

test('rejects trailing bytes and concatenated frames', () => {
  invalid(() => decodeNote(Buffer.from([0, 1, 0x61, 0x62])), RangeError);
  invalid(() => decodeNote(Buffer.concat([encodeNote('a'), encodeNote('b')])), RangeError);
});

test('rejects malformed UTF-8 rather than silently substituting U+FFFD', () => {
  invalid(() => decodeNote(Buffer.from([0, 2, 0xC3, 0x28])), TypeError);
  invalid(() => decodeNote(Buffer.from([0, 1, 0xE2])), TypeError);
});

test('rejects whitespace-only decoded payload', () => {
  invalid(() => decodeNote(Buffer.from([0, 2, 0x20, 0x0a])), TypeError);
});

test('retains a valid initial UTF-8 BOM and does not mutate the frame', () => {
  const frame = encodeNote('\uFEFFHello');
  const original = Buffer.from(frame);
  assert.equal(decodeNote(frame), '\uFEFFHello');
  assert.deepEqual(frame, original);
});

test('example runs from a different working directory with precise output', () => {
  const file = fileURLToPath(new URL('./example.js', import.meta.url));
  const run = spawnSync(process.execPath, [file], { cwd: tmpdir(), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, [
    'String length: 3',
    'UTF-8 bytes: 7',
    'Frame hex: 0007e282acf09f94a7',
    'Decoded note: €🔧',
    'Split decoded separately: false',
    'Split with StringDecoder: true',
    '',
  ].join('\n'));
});
