// An intentionally small, in-process model, not a Redis client.
export function createMemoryPubSub({ maxPending = 100 } = {}) {
  if (!Number.isSafeInteger(maxPending) || maxPending < 1) {
    throw new RangeError('maxPending must be a positive integer');
  }

  const subscriptions = new Map();
  const pending = [];
  let nextId = 0;

  function subscribe(channel, listener) {
    if (typeof channel !== 'string' || channel.length === 0 || typeof listener !== 'function') {
      throw new TypeError('subscribe requires a channel and listener');
    }
    const entry = { channel, listener, active: true };
    const id = ++nextId;
    subscriptions.set(id, entry);
    return () => {
      entry.active = false;
      subscriptions.delete(id);
    };
  }

  function publish(channel, message) {
    if (typeof channel !== 'string' || channel.length === 0) {
      throw new TypeError('publish requires a channel');
    }
    const targets = [...subscriptions.values()].filter((entry) => entry.channel === channel);
    if (pending.length + targets.length > maxPending) {
      throw new Error('local delivery buffer is full');
    }
    for (const entry of targets) pending.push({ entry, message });
    return targets.length; // Matched listeners, not completed work.
  }

  async function deliver() {
    const batch = pending.splice(0);
    const result = { processed: 0, failed: 0, dropped: 0 };
    for (const { entry, message } of batch) {
      if (!entry.active) {
        result.dropped += 1;
        continue;
      }
      try {
        await entry.listener(message);
        result.processed += 1;
      } catch {
        result.failed += 1;
      }
    }
    return result; // Failures are observed, not retried.
  }

  return { subscribe, publish, deliver, pendingCount: () => pending.length };
}
