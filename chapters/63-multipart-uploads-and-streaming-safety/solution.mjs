import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const HEADER_BYTES = 24;
export const MAX_FILE_BYTES = 64 * 1024;

export class UploadError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'UploadError';
    this.statusCode = statusCode;
  }
}

// Inspect while consuming the stream. Retain at most 24 header bytes, not the file.
export async function inspectPngFile(source, { maxBytes = MAX_FILE_BYTES, signal } = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < HEADER_BYTES) {
    throw new TypeError('maxBytes must be a safe integer >= 24');
  }

  let size = 0;
  let prefixSize = 0;
  const prefix = Buffer.alloc(HEADER_BYTES);
  const sink = new Writable({
    write(chunk, _encoding, done) {
      if (!Buffer.isBuffer(chunk)) {
        done(new UploadError('file stream must contain bytes'));
        return;
      }
      if (chunk.length > maxBytes - size) {
        done(new UploadError('file exceeds byte limit', 413));
        return;
      }
      size += chunk.length;
      const take = Math.min(chunk.length, HEADER_BYTES - prefixSize);
      if (take > 0) {
        chunk.copy(prefix, prefixSize, 0, take);
        prefixSize += take;
      }
      done();
    },
  });

  // pipeline coordinates backpressure, errors, abort and stream cleanup.
  await pipeline(source, sink, { signal });
  // The multipart parser stops forwarding bytes at its limit.
  if (source.truncated === true) {
    throw new UploadError('file exceeds byte limit', 413);
  }

  if (prefixSize < HEADER_BYTES || !prefix.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new UploadError('file does not have a PNG header');
  }
  if (prefix.readUInt32BE(8) !== 13 || prefix.toString('ascii', 12, 16) !== 'IHDR') {
    throw new UploadError('missing PNG IHDR header');
  }
  const width = prefix.readUInt32BE(16);
  const height = prefix.readUInt32BE(20);
  if (width === 0 || height === 0 || width > 2048 || height > 2048 || width * height > 4_000_000) {
    throw new UploadError('image dimensions exceed policy');
  }
  return { bytes: size, width, height };
}
