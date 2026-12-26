// This intentionally shares a channel between unrelated owners.
// Complete the lab by isolating each owner's live notifications.
export function createStatusFeed(bus) {
  return {
    listen(_ownerId, onStatus) {
      return bus.subscribe('desk:ch59:status', onStatus);
    },
    announce({ ticketId, status }) {
      return bus.publish('desk:ch59:status', { ticketId, status });
    },
  };
}
