// Lab starter: successful requests are cleaned up, but failures are retained.
export function createInFlightTracker({ maxInFlight = 4, maxPayloadBytes = 8192 } = {}) {
  if (!Number.isInteger(maxInFlight) || maxInFlight < 1 || maxInFlight > 1000 ||
      !Number.isInteger(maxPayloadBytes) || maxPayloadBytes < 1 || maxPayloadBytes > 65536) {
    throw new RangeError('invalid limits');
  }
  const active = new Map();

  async function run(id, payload, work) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,40}$/.test(id) ||
        typeof payload !== 'string' || Buffer.byteLength(payload, 'utf8') > maxPayloadBytes ||
        typeof work !== 'function') {
      throw new TypeError('invalid request');
    }
    if (active.has(id)) throw new Error('request already active');
    if (active.size >= maxInFlight) throw new Error('tracker capacity reached');
    active.set(id, { payload });
    const value = await work();
    active.delete(id); // A rejected Promise skips this line.
    return value;
  }

  return { run, activeIds: () => [...active.keys()] };
}
