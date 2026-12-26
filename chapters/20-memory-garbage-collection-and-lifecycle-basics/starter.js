import { EventEmitter } from 'node:events';

export function createTicketTimeline(bus, { maxEntries = 3, maxBytes = 96 } = {}) {
  if (!(bus instanceof EventEmitter)) throw new TypeError('bus must be an EventEmitter');
  // TODO: validate both limits before registering any listener.
  // TODO: copy, bound and inspect ticket:updated notifications.
  // TODO: implement snapshot(), stats() and idempotent stop().
  return {
    snapshot() { return []; },
    stats() { return { entries: 0, noteBytes: 0, closed: false }; },
    stop() {},
  };
}
