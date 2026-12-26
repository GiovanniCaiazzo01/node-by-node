import { performance } from 'node:perf_hooks';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { ticket } from './domain.mjs';

export function localTarget(value) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !/^\d+$/.test(url.port) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new RangeError('Expected http://127.0.0.1:<port>/');
  }
  return url.origin;
}

// The fixture returns fewer than 100 bytes. Keep the response read bounded even
// if a local server returns valid JSON surrounded by excessive whitespace.
const MAX_RESPONSE_BYTES = 8192;

// A warm-up failure has no measured latency sample. Do not confuse it
// with a programming error or a measured-request failure.
export class ProbeWarmupError extends Error {
  constructor(cause) {
    super(cause.message, { cause });
    this.name = 'ProbeWarmupError';
  }
}

async function readTicketResponse(response) {
  if (!response.body) throw new Error('missing response body');
  let size = 0;
  let body = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  // Leaving a for-await loop early cancels the response stream.
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_RESPONSE_BYTES) throw new Error('response too large');
    body += decoder.decode(chunk, { stream: true });
  }
  body += decoder.decode();
  const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (type !== 'application/json') throw new Error('unexpected content type');
  return JSON.parse(body);
}

export async function measure(origin, { attempts = 40, concurrency = 4, warmup = concurrency } = {}) {
  const base = localTarget(origin.endsWith('/') ? origin : `${origin}/`);
  if (![attempts, concurrency, warmup].every(Number.isInteger) || attempts < 1 || attempts > 1000 || concurrency < 1 || concurrency > 32 || warmup < 0 || warmup > 100) {
    throw new RangeError('Invalid workload size');
  }
  // A positive warm-up shorter than the concurrency limit cannot fill all
  // client slots. Use zero explicitly to skip warm-up altogether.
  if (warmup > 0 && warmup < concurrency) {
    throw new RangeError('Warm-up requests must cover the concurrency limit (or be zero)');
  }
  let succeeded = 0;
  let failed = 0;
  const timings = [];
  async function one(record) {
    const start = performance.now();
    try {
      // Do not let a loopback server redirect the probe to another origin.
      const result = await fetch(`${base}/tickets/101`, { signal: AbortSignal.timeout(3000), redirect: 'error' });
      const data = await readTicketResponse(result);
      const expected = ticket();
      if (result.status !== 200 || !isDeepStrictEqual(data, expected)) throw new Error('response mismatch');
      if (record) { succeeded++; timings.push(performance.now() - start); }
    } catch (error) {
      if (record) failed++;
      else throw error;
    }
  }
  // Refill a free slot immediately: fixed-size waves wait for the slowest
  // response and impose artificial idle time on the measured workload.
  // Stop starting new warm-up requests after a failure, but let those already
  // running settle before reporting that the experiment is invalid.
  async function runWindow(total, record) {
    let next = 0;
    let firstFailure = null;
    async function worker() {
      while (next < total && !firstFailure) {
        next++;
        try { await one(record); }
        catch (error) { firstFailure ??= error; }
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
    if (firstFailure) throw firstFailure;
  }
  try {
    await runWindow(warmup, false);
  } catch (error) {
    throw new ProbeWarmupError(error);
  }
  const started = performance.now();
  await runWindow(attempts, true);
  const durationMs = performance.now() - started;
  timings.sort((a, b) => a - b);
  const percentile = p => timings.length ? Number(timings[Math.ceil(p * timings.length) - 1].toFixed(3)) : null;
  return {
    workload: { method: 'GET', path: '/tickets/101', attempts, concurrency, warmup },
    succeeded, failed, p50Ms: percentile(0.5), p95Ms: percentile(0.95), durationMs: Number(durationMs.toFixed(3))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const USAGE = 'Usage: node probe.mjs http://127.0.0.1:<port> [attempts] [concurrency]';
  const [origin, attemptArg, clientArg, ...extra] = process.argv.slice(2);
  const attempts = attemptArg === undefined ? 40 : Number(attemptArg);
  const concurrency = clientArg === undefined ? 4 : Number(clientArg);
  let valid = Boolean(origin) && extra.length === 0 &&
    [attempts, concurrency].every(Number.isInteger) &&
    attempts >= 1 && attempts <= 1000 && concurrency >= 1 && concurrency <= 32;
  if (valid) {
    try { localTarget(origin.endsWith('/') ? origin : `${origin}/`); }
    catch { valid = false; }
  }
  if (!valid) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    try {
      const result = await measure(origin, { attempts, concurrency });
      console.log(JSON.stringify(result, null, 2));
      if (result.failed) process.exitCode = 1;
    } catch (error) {
      // A failed warm-up is an experiment failure, not an invalid CLI argument.
      console.error(`FAIL: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
