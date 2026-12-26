import { gzip } from 'node:zlib';
import { promisify } from 'node:util';

const gzipAsync = promisify(gzip);

// This uses Node's native compression API, not a JavaScript Worker thread.
export async function compressNote(note) {
  return gzipAsync(Buffer.from(note, 'utf8'));
}

export async function compressTicketNotes(notes, { concurrency = 2, compress = compressNote } = {}) {
  if (!Array.isArray(notes) || notes.length > 20 ||
      Array.from(notes).some((note) => typeof note !== 'string' ||
        note.length === 0 || Buffer.byteLength(note, 'utf8') > 4096)) {
    throw new TypeError('notes must contain up to 20 nonempty strings of at most 4096 UTF-8 bytes');
  }
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    throw new RangeError('concurrency must be an integer from 1 to 4');
  }
  if (typeof compress !== 'function') {
    throw new TypeError('compress must be a function');
  }

  const results = new Array(notes.length);
  let next = 0;
  let failed = false;
  let failure;

  async function runOneLane() {
    while (!failed && next < notes.length) {
      const index = next++;
      try {
        const compressed = await compress(notes[index]);
        if (!Buffer.isBuffer(compressed)) {
          throw new TypeError('compress must return a Buffer');
        }
        results[index] = compressed;
      } catch (error) {
        if (!failed) {
          failed = true;
          failure = error;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, notes.length) }, runOneLane));
  if (failed) throw failure;
  return results;
}
