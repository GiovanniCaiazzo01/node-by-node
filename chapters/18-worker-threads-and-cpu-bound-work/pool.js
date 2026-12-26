import { Worker } from 'node:worker_threads';

const MIN_LIMIT = 2;
const MAX_LIMIT = 2_000_000;
const MAX_BATCH = 64;
const MAX_WORKERS = 4;

function abortError() {
  return new DOMException('The prime batch was cancelled', 'AbortError');
}

// Workers are reused *within* this batch; they are shut down before it settles.
// makeWorker is a trusted test seam, not a setting supplied by API callers.
export async function runPrimeBatch(limits, {
  size = 2,
  signal,
  makeWorker = () => new Worker(new URL('./prime-worker.js', import.meta.url)),
} = {}) {
  if (!Array.isArray(limits) || limits.length > MAX_BATCH ||
      Array.from(limits).some((limit) => !Number.isSafeInteger(limit) || limit < MIN_LIMIT || limit > MAX_LIMIT)) {
    throw new RangeError(`limits must be an array of at most ${MAX_BATCH} integers from ${MIN_LIMIT} to ${MAX_LIMIT}`);
  }
  if (!Number.isInteger(size) || size < 1 || size > MAX_WORKERS) {
    throw new RangeError(`size must be an integer from 1 to ${MAX_WORKERS}`);
  }
  if (typeof makeWorker !== 'function') throw new TypeError('makeWorker must be a function');
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new TypeError('signal must be an AbortSignal');
  }
  if (signal?.aborted) throw abortError();
  if (limits.length === 0) return [];

  return new Promise((resolve, reject) => {
    const results = new Array(limits.length);
    const slots = [];
    let next = 0;
    let completed = 0;
    let closing = false;

    const cleanup = async (failure) => {
      if (closing) return;
      closing = true;
      signal?.removeEventListener('abort', onAbort);
      // Cancellation can happen inside makeWorker() before its returned slot is registered.
      await Promise.resolve();
      const outcomes = await Promise.allSettled(slots.map(({ worker }) =>
        Promise.resolve().then(() => worker.terminate())));
      for (const slot of slots) {
        slot.worker.off('message', slot.onMessage);
        slot.worker.off('error', slot.onError);
        slot.worker.off('exit', slot.onExit);
        slot.worker.off('messageerror', slot.onMessageError);
      }
      const terminationFailure = outcomes.find((outcome) => outcome.status === 'rejected');
      if (failure) reject(failure.reason);
      else if (terminationFailure) reject(terminationFailure.reason);
      else resolve(results);
    };

    const fail = reason => { void cleanup({ reason }); };
    const onAbort = () => fail(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });

    const dispatch = (slot) => {
      if (closing || next >= limits.length) return;
      const index = next++;
      slot.activeIndex = index;
      try {
        slot.worker.postMessage({ index, limit: limits[index] });
      } catch (error) {
        fail(error);
      }
    };

    for (let i = 0; i < Math.min(size, limits.length) && !closing; i++) {
      try {
        const worker = makeWorker();
        if (!worker || ['on', 'off', 'postMessage', 'terminate'].some((method) => typeof worker[method] !== 'function')) {
          throw new TypeError('makeWorker must return a Worker-like object');
        }
        const slot = { worker, activeIndex: null };
        slot.onMessage = (message) => {
          if (closing) return;
          const index = slot.activeIndex;
          if (index === null || message?.index !== index ||
              !Number.isSafeInteger(message.count) || message.count < 0) {
            fail(new Error('Unexpected worker response'));
            return;
          }
          results[index] = message.count;
          slot.activeIndex = null;
          completed++;
          if (completed === limits.length) void cleanup();
          else dispatch(slot);
        };
        slot.onError = fail;
        slot.onExit = (code) => {
          if (!closing) fail(new Error(`Worker exited before batch finished (code ${code})`));
        };
        slot.onMessageError = fail;
        slots.push(slot);
        worker.on('message', slot.onMessage);
        worker.on('error', slot.onError);
        worker.on('exit', slot.onExit);
        worker.on('messageerror', slot.onMessageError);
      } catch (error) {
        fail(error);
      }
    }
    if (signal?.aborted && !closing) onAbort();
    if (!closing) for (const slot of slots) dispatch(slot);
  });
}
