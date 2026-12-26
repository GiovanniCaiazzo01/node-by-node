// Lab starter: a ticket ID is NOT a unique ID for each status-change event.
// It can also allow malformed or private fields through.
export function createNoticeProcessor(send) {
  return async job => {
    const { ownerId, ticketId, status } = job.data;
    await send({ ownerId, ticketId, status }, { idempotencyKey: `ticket-${ticketId}` });
    return { acceptedBySender: true };
  };
}
