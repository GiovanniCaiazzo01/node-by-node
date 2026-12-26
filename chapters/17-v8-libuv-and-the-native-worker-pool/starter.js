import { gzip } from 'node:zlib';
import { promisify } from 'node:util';

const gzipAsync = promisify(gzip);

export async function compressNote(note) {
  return gzipAsync(Buffer.from(note, 'utf8'));
}

// Complete the validation, bounded scheduling and failure behavior.
export async function compressTicketNotes(notes, { concurrency = 2, compress = compressNote } = {}) {
  return Promise.all(notes.map((note) => compress(note)));
}
