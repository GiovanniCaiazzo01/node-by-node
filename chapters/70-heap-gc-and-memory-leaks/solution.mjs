// This tracker owns request data only while its asynchronous work is unsettled.
export function createInFlightTracker({ maxInFlight = 4, maxPayloadBytes = 8192 } = {}) {
  if (!Number.isInteger(maxInFlight) || maxInFlight < 1 || maxInFlight > 1000 ||
      !Number.isInteger(maxPayloadBytes) || maxPayloadBytes < 1 || maxPayloadBytes > 65536) {
    throw new RangeError('limits must be positive integers within the chapter ceilings');
  }

  const active = new Map();

  async function run(id, payload, work) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,40}$/.test(id) ||
        typeof payload !== 'string' || Buffer.byteLength(payload, 'utf8') > maxPayloadBytes ||
        typeof work !== 'function') {
      throw new TypeError('expected a short request ID, bounded text and work function');
    }
    if (active.has(id)) throw new Error('request already active');
    if (active.size >= maxInFlight) throw new Error('tracker capacity reached');

    // The map intentionally owns the text while work is in progress.
    active.set(id, { payload });
    try {
      return await work();
    } finally {
      active.delete(id);
    }
  }

  return { run, activeIds: () => [...active.keys()] };
}
