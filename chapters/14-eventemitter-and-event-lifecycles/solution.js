import { EventEmitter } from 'node:events';

/** Register a ticket watcher and return an idempotent unsubscribe function. */
export function watchTicket(emitter, ticketId, handlers, { once = false } = {}) {
  if (!(emitter instanceof EventEmitter)) {
    throw new TypeError('emitter must be an EventEmitter');
  }
  if (!Number.isSafeInteger(ticketId) || ticketId < 1) {
    throw new RangeError('ticketId must be a positive safe integer');
  }
  if (!handlers || typeof handlers.onUpdate !== 'function' ||
      typeof handlers.onError !== 'function') {
    throw new TypeError('onUpdate and onError must be functions');
  }
  if (typeof once !== 'boolean') {
    throw new TypeError('once must be a boolean');
  }

  let active = true;

  function stop() {
    if (!active) return;
    active = false;
    emitter.off('ticket:updated', handleUpdate);
    emitter.off('error', handleError);
  }

  function handleUpdate(ticket) {
    if (!active || ticket?.id !== ticketId) return;
    // Detach before calling user code: it may synchronously emit again.
    if (once) stop();
    handlers.onUpdate(ticket);
  }

  function handleError(error) {
    if (active) handlers.onError(error);
  }

  emitter.on('ticket:updated', handleUpdate);
  emitter.on('error', handleError);
  return stop;
}
