import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

async function main() {
  if (process.argv.length !== 3) {
    console.error('Usage: node check.mjs ./candidate.mjs');
    process.exitCode = 2;
    return;
  }
  let summarizeBaseline;
  try {
    ({ summarizeBaseline } = await import(pathToFileURL(resolve(process.argv[2])).href));
  } catch (error) {
    console.error(`Cannot load candidate: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (typeof summarizeBaseline !== 'function') {
    console.error('Candidate must export summarizeBaseline');
    process.exitCode = 1;
    return;
  }
  try {
    const input = {
      warmup: [{ ok: true, ms: 900 }],
      measured: [{ ok: true, ms: 20 }, { ok: false, ms: 30 }, { ok: true, ms: 10 }],
      elapsedMs: 800,
    };
    const { errorRate, ...summary } = summarizeBaseline(input);
    assert.ok(typeof errorRate === 'number' && Math.abs(errorRate - 1 / 3) < 1e-12,
      'failures must enter the error-rate denominator');
    assert.deepEqual(summary, {
      attempts: 3, successes: 2, failures: 1,
      elapsedMs: 800, requestsPerSecond: 3.75, p50Ms: 10, p95Ms: 20,
    }, 'report measured attempts and successful nearest-rank latencies using measured wall time');
    assert.deepEqual(summarizeBaseline({ warmup: [], measured: [{ ok: false, ms: 4 }], elapsedMs: 250 }), {
      attempts: 1, successes: 0, failures: 1, errorRate: 1,
      elapsedMs: 250, requestsPerSecond: 4, p50Ms: null, p95Ms: null,
    }, 'retain all-failure attempts without claiming any success latency');
    for (const [label, changes] of [
      ['warm-up must be an array', { warmup: null }],
      ['empty measured phase', { measured: [] }],
      ['nonpositive elapsed time', { elapsedMs: 0 }],
      ['nonfinite elapsed time', { elapsedMs: Infinity }],
      ['nonfinite sample latency', { measured: [{ ok: true, ms: NaN }] }],
      ['negative sample latency', { measured: [{ ok: false, ms: -1 }] }],
      ['nonboolean sample outcome', { measured: [{ ok: 'false', ms: 5 }] }],
    ]) {
      assert.throws(() => summarizeBaseline({ ...input, ...changes }), Error, `reject ${label}`);
    }
    console.log('PASS: warm-up exclusion, error rate, percentiles, throughput and invalid data');
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
await main();
