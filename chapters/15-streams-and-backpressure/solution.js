import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { TextDecoder } from 'node:util';

const MAX_LINE_BYTES = 256;
const STATUSES = new Set(['open', 'in_progress', 'resolved']);

function summarize(line) {
  if (line.length === 0) throw new SyntaxError('Empty ticket line');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(line);
  const ticket = JSON.parse(text);
  if (ticket === null || typeof ticket !== 'object' || Array.isArray(ticket) ||
      !Number.isSafeInteger(ticket.id) || ticket.id <= 0 ||
      !STATUSES.has(ticket.status)) {
    throw new TypeError('Each ticket needs a positive integer id and a valid status');
  }
  return Buffer.from(`#${ticket.id}: ${ticket.status}\n`, 'utf8');
}

async function* ticketLines(chunks) {
  let pending = Buffer.alloc(0);
  for await (const chunk of chunks) {
    if (!Buffer.isBuffer(chunk)) throw new TypeError('Expected Buffer chunks');
    let offset = 0;
    while (offset < chunk.length) {
      const newline = chunk.indexOf(0x0a, offset);
      const end = newline === -1 ? chunk.length : newline;
      const piece = chunk.subarray(offset, end);
      if (pending.length + piece.length > MAX_LINE_BYTES) {
        throw new RangeError(`Ticket line exceeds ${MAX_LINE_BYTES} bytes`);
      }
      pending = Buffer.concat([pending, piece], pending.length + piece.length);
      if (newline === -1) break;
      yield summarize(pending);
      pending = Buffer.alloc(0);
      offset = newline + 1;
    }
  }
  if (pending.length) yield summarize(pending); // Final line need not end in LF.
}

export async function exportTicketSummaries(source, destination, { signal } = {}) {
  if (!(source instanceof Readable) || !(destination instanceof Writable)) {
    throw new TypeError('Provide a Readable source and Writable destination');
  }
  await pipeline(source, ticketLines, destination, { signal });
}
