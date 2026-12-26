import assert from 'node:assert/strict';
import { startScenario } from '../75-performance-debugging-laboratory/service.mjs';
import { runBatch } from '../67-performance-experiments-and-baselines/load.mjs';
import { summarizeMeasured } from '../67-performance-experiments-and-baselines/baseline.mjs';
import { matchesTicketView, EXPECTED_TICKET_VIEW } from '../75-performance-debugging-laboratory/contract.mjs';

// Reuse the previously taught HTTP fixture rather than building a new pretend service.
export async function runExperiment({ delayMs = 25, count = 24, warmup = 8, concurrency = 4, rounds = 3, timeoutMs = 1000 } = {}) {
  if (![count, warmup, concurrency, rounds, timeoutMs].every(Number.isSafeInteger) ||
      count < 1 || count > 200 || warmup < 0 || warmup > 50 ||
      concurrency < 1 || concurrency > 8 || rounds < 1 || rounds > 6 ||
      timeoutMs < 100 || timeoutMs > 3000) {
    throw new RangeError('Use bounded count, warmup, concurrency, rounds and timeoutMs');
  }
  const scenario = await startScenario({ delayMs });
  const settings = { method: 'GET', path: '/tickets/101/view', dependencyDelayMs: delayMs, count, warmup, concurrency, timeoutMs };
  try {
    async function view(mode, fail = false) {
      const response = await fetch(`${scenario.apiUrl}/tickets/101/view?mode=${mode}${fail ? '&fail=1' : ''}`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      return { status: response.status, body: await response.json() };
    }
    const before = await view('before');
    const after = await view('after');
    assert.equal(before.status, 200);
    assert.deepEqual(before.body, EXPECTED_TICKET_VIEW, 'A shared wrong response is not correctness');
    assert.deepEqual(after, before, 'Both versions must return identical ticket views');
    for (const mode of ['before', 'after']) {
      assert.deepEqual(await view(mode, true), {
        status: 502, body: { error: 'dependency_failed' },
      }, `Preserve failed-dependency behavior in ${mode}`);
    }
    const pairs = [];
    for (let round = 0; round < rounds; round++) {
      const order = round % 2 === 0 ? ['before', 'after'] : ['after', 'before'];
      const pair = {};
      for (const mode of order) {
        const url = `${scenario.apiUrl}/tickets/101/view?mode=${mode}`;
        if (warmup) {
          const warming = await runBatch({ url, count: warmup, concurrency, timeoutMs, validateResponse: matchesTicketView });
          if (warming.samples.some(sample => !sample.ok)) throw new Error('Warm-up returned an invalid ticket view');
        }
        scenario.reset();
        const result = await runBatch({ url, count, concurrency, timeoutMs, validateResponse: matchesTicketView });
        const summary = summarizeMeasured(result.samples, result.elapsedMs);
        const downstream = scenario.snapshot();
        if (downstream.active !== 0) throw new Error('Downstream did not drain');
        pair[mode] = {
          settings: { ...settings }, attempts: summary.attempts, failures: summary.failures,
          p95Ms: summary.p95Ms, requestsPerSecond: summary.requestsPerSecond,
          peakDownstream: downstream.peakConcurrent, downstreamCalls: downstream.calls,
        };
      }
      pairs.push(pair);
    }
    return { contractChecked: true, failureChecked: true, pairs };
  } finally {
    await scenario.close();
  }
}
