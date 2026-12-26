const STATUSES = new Set(['open', 'in_progress', 'resolved']);

function positiveId(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer`);
  }
  return value;
}

export function statusPayload({ ownerId, ticketId, status } = {}) {
  positiveId(ownerId, 'ownerId');
  positiveId(ticketId, 'ticketId');
  if (!STATUSES.has(status)) throw new TypeError('unknown ticket status');
  return { ownerId, ticketId, status };
}

// The server must supply a verified ownerId. This function does not authenticate HTTP callers.
export function createTicketJob(queue) {
  if (!queue || typeof queue.add !== 'function') throw new TypeError('queue.add is required');
  return async function enqueueStatus(change) {
    const payload = statusPayload(change);
    // A rejected add is NOT proof that work was queued. Let the caller handle the error.
    return queue.add('ticket-status-email', payload, {
      attempts: 3,
      backoff: { type: 'fixed', delay: 2_000 },
      removeOnComplete: false,
      removeOnFail: false
    });
  };
}
