// LAB: correct this policy; read lab.md before opening solution.mjs.
export function chooseAdmission({ active, queued, size, maxQueued }) {
  if (![active, queued, size, maxQueued].every(Number.isSafeInteger) ||
      size < 1 || size > 4 || maxQueued < 0 || maxQueued > 16 ||
      active < 0 || active > size || queued < 0 || queued > maxQueued) {
    throw new RangeError('invalid admission state');
  }
  // BUG: the queue decision comes before the idle-slot decision.
  if (queued < maxQueued) return 'queue';
  if (active < size) return 'start';
  return 'reject';
}
