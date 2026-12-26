import { performance } from 'node:perf_hooks';
import { createSecurityServer } from '../27-trust-boundaries-and-http-security/solution.js';
import { withServer } from './test-helpers.mjs';

const COUNT = 40;

function percentile(sorted, fraction) {
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}

async function sample(url, concurrency) {
  let next = 0;
  let failures = 0;
  const latencies = [];
  const started = performance.now();

  async function worker() {
    while (next < COUNT) {
      next++; // A synchronous counter increment assigns one request per worker.
      const begin = performance.now();
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
        const body = await response.json();
        if (response.status !== 200 || !Array.isArray(body) || body[0]?.id !== 'T-42') {
          throw new Error('unexpected HTTP response');
        }
      } catch (error) {
        failures++;
        console.error(`Request failed: ${error.message}`);
      } finally {
        latencies.push(performance.now() - begin);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  const elapsedMs = performance.now() - started;
  latencies.sort((a, b) => a - b);
  return { concurrency, completed: latencies.length, failures, elapsedMs,
    p50Ms: percentile(latencies, 0.5), p95Ms: percentile(latencies, 0.95),
    attemptsPerSecond: COUNT / (elapsedMs / 1_000) };
}

await withServer(createSecurityServer, async (port) => {
  const url = `http://127.0.0.1:${port}/tickets`;
  for (let i = 0; i < 5; i++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
    if (response.status !== 200) throw new Error('warm-up request failed');
    await response.arrayBuffer();
  }
  console.log(`Node ${process.version}; ${process.platform}/${process.arch}; `
    + `${COUNT} requests per run; one local server; 5 warm-up requests`);
  for (const concurrency of [1, 4]) {
    const r = await sample(url, concurrency);
    console.log(JSON.stringify({ ...r, elapsedMs: +r.elapsedMs.toFixed(1),
      p50Ms: +r.p50Ms.toFixed(2), p95Ms: +r.p95Ms.toFixed(2),
      attemptsPerSecond: +r.attemptsPerSecond.toFixed(1) }));
    if (r.failures > 0) process.exitCode = 1;
  }
});
