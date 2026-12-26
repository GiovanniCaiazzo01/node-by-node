import { Buffer } from 'node:buffer';

export const MAX_NOTE_BYTES = 64;

// Wire format: two-byte big-endian UTF-8 payload length, then exactly that many bytes.
export function encodeNote(note) {
  if (typeof note !== 'string' || note.trim().length === 0) {
    throw new TypeError('Note must be a non-blank string');
  }

  const payload = Buffer.from(note, 'utf8');
  if (payload.length > MAX_NOTE_BYTES) {
    throw new RangeError(`Note exceeds ${MAX_NOTE_BYTES} UTF-8 bytes`);
  }

  const frame = Buffer.alloc(2 + payload.length);
  frame.writeUInt16BE(payload.length, 0);
  payload.copy(frame, 2);
  return frame;
}

export function decodeNote(frame) {
  if (!Buffer.isBuffer(frame)) {
    throw new TypeError('Frame must be a Buffer');
  }
  if (frame.length < 2) {
    throw new RangeError('Frame has no complete length prefix');
  }

  const byteCount = frame.readUInt16BE(0);
  if (byteCount === 0 || byteCount > MAX_NOTE_BYTES) {
    throw new RangeError('Invalid note byte count');
  }
  if (frame.length !== 2 + byteCount) {
    throw new RangeError('Truncated frame or trailing bytes');
  }

  // Unlike Buffer.toString('utf8'), fatal decoding rejects malformed UTF-8.
  // ignoreBOM: true preserves an initial U+FEFF rather than dropping it.
  const note = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(frame.subarray(2));
  if (note.trim().length === 0) {
    throw new TypeError('Decoded note must not be blank');
  }
  return note;
}
