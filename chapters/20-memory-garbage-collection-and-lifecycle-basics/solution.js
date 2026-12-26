import { EventEmitter } from 'node:events';

/** Keep a bounded copy of recent, trusted in-process ticket updates. */
export function createTicketTimeline(bus, { maxEntries = 3, maxBytes = 96 } = {}) {
  if (!(bus instanceof EventEmitter)) {
    throw new TypeError('bus must be an EventEmitter');
  }
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 100) {
    throw new RangeError('maxEntries must be an integer from 1 to 100');
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > 4096) {
    throw new RangeError('maxBytes must be an integer from 1 to 4096');
  }

  let entries = [];
  let noteBytes = 0;
  let closed = false;

  function onUpdate(update) {
    if (closed) return;
    // Ignore malformed notifications; this observer does not own the publisher.
    if (update === null || typeof update !== 'object' || Array.isArray(update) ||
        typeof update.id !== 'string' || update.id.length === 0 ||
        !['open', 'in_progress', 'resolved'].includes(update.status) ||
        typeof update.note !== 'string') return;

    const bytes = Buffer.byteLength(update.note, 'utf8');
    if (bytes > maxBytes) return;

    // Copy scalar fields rather than retaining the publisher's whole object.
    entries.push({ id: update.id, status: update.status, note: update.note });
    noteBytes += bytes;
    while (entries.length > maxEntries || noteBytes > maxBytes) {
      const old = entries.shift();
      noteBytes -= Buffer.byteLength(old.note, 'utf8');
    }
  }

  bus.on('ticket:updated', onUpdate);
  return {
    snapshot() { return entries.map((entry) => ({ ...entry })); },
    stats() { return { entries: entries.length, noteBytes, closed }; },
    stop() {
      if (closed) return;
      closed = true;
      bus.off('ticket:updated', onUpdate);
      entries = [];
      noteBytes = 0;
    },
  };
}
