// Deliberately unsafe: blindly serializes the whole ticket, including private fields.
export function createTicketJob(queue) {
  return async change => queue.add('ticket-status-email', change, {
    attempts: 3,
    backoff: { type: 'fixed', delay: 2_000 }
  });
}
