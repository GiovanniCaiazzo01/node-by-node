import { finished } from 'node:stream/promises';

// A rejected multipart file still needs a reader so the parser can advance.
// Call only after the multipart parser has applied its per-file size limit.
export async function drainRejectedFile(file) {
  if (!file || typeof file.resume !== 'function') {
    throw new TypeError('A readable file stream is required');
  }
  const ended = finished(file, { cleanup: true });
  file.resume();
  await ended;
}
