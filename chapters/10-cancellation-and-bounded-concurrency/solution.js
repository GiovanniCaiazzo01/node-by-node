// A small in-memory worker pool: at most `concurrency` handlers are in flight.
export async function mapTicketsBounded(ticketIds, handleTicket, { concurrency = 2, signal } = {}) {
  if (!Array.isArray(ticketIds)) throw new TypeError('ticketIds must be an array');
  if (typeof handleTicket !== 'function') throw new TypeError('handleTicket must be a function');
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
    throw new RangeError('concurrency must be a positive safe integer');
  }
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new TypeError('signal must be an AbortSignal');
  }
  signal?.throwIfAborted();
  if (ticketIds.length === 0) return [];

  const stop = new AbortController();
  const sharedSignal = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const results = new Array(ticketIds.length);
  let nextIndex = 0;
  let handlerFailure;

  async function worker() {
    while (nextIndex < ticketIds.length && !sharedSignal.aborted) {
      const index = nextIndex++;
      try {
        results[index] = await handleTicket(ticketIds[index], { index, signal: sharedSignal });
      } catch (error) {
        // Keep the first failure. Other handlers may still be settling.
        if (!sharedSignal.aborted) {
          handlerFailure = { reason: error };
          stop.abort(error);
        }
        return;
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, ticketIds.length) },
    () => worker(),
  );
  await Promise.all(workers); // Do not reject while sibling handlers are still running.
  if (handlerFailure) throw handlerFailure.reason;
  sharedSignal.throwIfAborted();
  return results;
}
