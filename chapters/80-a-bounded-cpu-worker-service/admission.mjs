// The rule the lab asks you to write: an idle Worker first, then the queue.
export function chooseAdmission({ active, queued, size, maxQueued }) {
  if (![active, queued, size, maxQueued].every(Number.isSafeInteger) ||
      size < 1 || size > 4 || maxQueued < 0 || maxQueued > 16 ||
      active < 0 || active > size || queued < 0 || queued > maxQueued) {
    throw new RangeError('invalid admission state');
  }
  if (active < size) return 'start';
  if (queued < maxQueued) return 'queue';
  return 'reject';
}
