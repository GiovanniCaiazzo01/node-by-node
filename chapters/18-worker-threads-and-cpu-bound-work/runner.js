import { Worker } from 'node:worker_threads';

// The factory is a trusted test seam, not an input from HTTP clients.
export async function runPrimeJob(limit, {
  makeWorker = () => new Worker(new URL('./prime-worker.js', import.meta.url)),
} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 2_000_000) {
    throw new RangeError('limit must be an integer from 2 to 2,000,000');
  }
  if (typeof makeWorker !== 'function') throw new TypeError('makeWorker must be a function');

  const worker = makeWorker();
  let onMessage;
  let onError;
  let onExit;
  let jobFailed = false;
  try {
    return await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (settle, value) => {
        if (settled) return;
        settled = true;
        settle(value);
      };
      onMessage = (message) => {
        if (message?.index !== 0 || !Number.isSafeInteger(message.count) || message.count < 0) {
          finish(reject, new Error('Unexpected worker response'));
        } else finish(resolve, message.count);
      };
      onError = (error) => finish(reject, error);
      onExit = (code) => finish(reject, new Error(`Worker exited before replying (code ${code})`));
      worker.on('message', onMessage);
      worker.on('error', onError);
      worker.on('exit', onExit);
      try { worker.postMessage({ index: 0, limit }); }
      catch (error) { finish(reject, error); }
    });
  } catch (error) {
    jobFailed = true;
    throw error;
  } finally {
    // Keep the error listener until asynchronous termination finishes.
    try {
      await worker.terminate();
    } catch (error) {
      if (!jobFailed) throw error;
    } finally {
      worker.off('message', onMessage);
      worker.off('error', onError);
      worker.off('exit', onExit);
    }
  }
}
