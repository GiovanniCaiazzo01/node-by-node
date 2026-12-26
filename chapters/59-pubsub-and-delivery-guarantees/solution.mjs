const STATUSES = new Set(['open', 'in_progress', 'resolved']);

function positiveId(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive integer`);
  }
  return value;
}

function channelForOwner(ownerId) {
  return `desk:ch59:owner:${positiveId(ownerId, 'ownerId')}:status`;
}

export function createStatusFeed(bus) {
  if (!bus || typeof bus.subscribe !== 'function' || typeof bus.publish !== 'function') {
    throw new TypeError('A publish/subscribe adapter is required');
  }
  return {
    listen(ownerId, onStatus) {
      if (typeof onStatus !== 'function') throw new TypeError('onStatus must be a function');
      return bus.subscribe(channelForOwner(ownerId), onStatus);
    },
    announce({ ownerId, ticketId, status }) {
      positiveId(ticketId, 'ticketId');
      if (!STATUSES.has(status)) throw new TypeError('Unsupported status');
      return bus.publish(channelForOwner(ownerId), { ticketId, status });
    },
  };
}
