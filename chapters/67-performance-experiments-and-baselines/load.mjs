import { performance } from 'node:perf_hooks';

// This fixture normally returns a small JSON document. A broken endpoint should
// not force a load generator to buffer an arbitrarily large response.
const MAX_RESPONSE_BYTES = 64 * 1024;

async function consumeBoundedBody(response, collectText) {
  if (!response.body) return collectText ? '' : undefined;
  let size = 0;
  const decoder = collectText ? new TextDecoder('utf-8', { fatal: true }) : null;
  let text = '';
  // Without a validator, discard chunks. With one, collect at most 64 KiB.
  // Exiting early cancels the Web ReadableStream.
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_RESPONSE_BYTES) throw new Error('response body exceeds fixture limit');
    if (decoder) text += decoder.decode(chunk, { stream: true });
  }
  return decoder ? text + decoder.decode() : undefined;
}

// Fetch honors the signal, but a caller-supplied asynchronous validator may not.
// Race validation against the SAME request deadline and always remove the listener.
async function validateWithinDeadline(validateResponse, response, text, signal) {
  signal.throwIfAborted();
  let onAbort;
  const deadline = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    // Handle abort between the first check and listener installation.
    if (signal.aborted) onAbort();
  });
  try {
    return await Promise.race([
      Promise.resolve().then(() => validateResponse(response, text)),
      deadline,
    ]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/** Bounded, closed-loop HTTP requests to a caller-owned URL. No retries. */
export async function runBatch({ url, count, concurrency, timeoutMs = 1000, fetchImpl = fetch, validateResponse }) {
  let target;
  try { target = new URL(url); } catch { throw new TypeError('url must be valid'); }
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port ||
      target.username || target.password) {
    throw new TypeError('this exercise only accepts an HTTP loopback URL without credentials');
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > 10000) {
    throw new RangeError('count must be an integer from 1 to 10000');
  }
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 64) {
    throw new RangeError('concurrency must be an integer from 1 to 64');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 30000) {
    throw new RangeError('timeoutMs must be between 0 and 30000');
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
  if (validateResponse !== undefined && typeof validateResponse !== 'function') {
    throw new TypeError('validateResponse must be a function');
  }

  const samples = new Array(count);
  let next = 0;
  const wallStart = performance.now();
  const worker = async () => {
    while (next < count) {
      const index = next++;
      const start = performance.now();
      let ok = false;
      try {
        const signal = AbortSignal.timeout(timeoutMs);
        const response = await fetchImpl(url, {
          method: 'GET',
          cache: 'no-store',
          // A redirect could leave the selected host or skew which endpoint we time.
          redirect: 'error',
          signal,
        });
        // Headers alone are not a completed request; read without buffering an unlimited body.
        const text = await consumeBoundedBody(response, Boolean(validateResponse));
        signal.throwIfAborted();
        ok = response.ok && (!validateResponse ||
          (await validateWithinDeadline(validateResponse, response, text, signal)) === true);
      } catch {
        // Network errors and deadlines count as failed attempts, not missing data.
      }
      samples[index] = { ok, ms: performance.now() - start };
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, count) }, () => worker()));
  return { samples, elapsedMs: performance.now() - wallStart };
}
