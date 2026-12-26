import { setImmediate as yieldToEventLoop } from 'node:timers/promises';

// Process a small group, then let other event-loop callbacks run.
export async function processTicketUpdates(ticketIds, handleTicket, batchSize = 2) {
  if (!Array.isArray(ticketIds)) {
    throw new TypeError('ticketIds must be an array');
  }
  if (typeof handleTicket !== 'function') {
    throw new TypeError('handleTicket must be a function');
  }
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
    throw new RangeError('batchSize must be a positive safe integer');
  }

  for (let offset = 0; offset < ticketIds.length; offset += batchSize) {
    await yieldToEventLoop();
    for (const ticketId of ticketIds.slice(offset, offset + batchSize)) {
      await handleTicket(ticketId);
    }
  }

  return ticketIds.length;
}
