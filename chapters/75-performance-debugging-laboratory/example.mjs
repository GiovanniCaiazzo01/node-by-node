import assert from 'node:assert/strict';
import { startScenario } from './service.mjs';
import { matchesTicketView } from './contract.mjs';
import { runBatch } from '../67-performance-experiments-and-baselines/load.mjs';
import { summarizeMeasured } from '../67-performance-experiments-and-baselines/baseline.mjs';

const scenario = await startScenario();
try {
  // Verify response equality before interpreting any apparent speed change.
  const probe = async mode => {
    const response = await fetch(`${scenario.apiUrl}/tickets/101/view?mode=${mode}`);
    const text = await response.text();
    if (!matchesTicketView(response, text)) throw new Error(`Probe ${mode} returned a different ticket contract`);
    return JSON.parse(text);
  };
  const beforeView = await probe('before');
  const afterView = await probe('after');
  assert.deepStrictEqual(afterView, beforeView, 'Views disagree; do not compare performance');
  for (const mode of ['before', 'after']) {
    const response = await fetch(`${scenario.apiUrl}/tickets/101/view?mode=${mode}&fail=1`);
    assert.equal(response.headers.get('content-type')?.split(';', 1)[0], 'application/json');
    assert.deepStrictEqual({ status: response.status, body: await response.json() },
      { status: 502, body: { error: 'dependency_failed' } }, `Failure contract changed for ${mode}`);
  }
  console.log('Same JSON for before/after:', JSON.stringify(beforeView));
  console.log('Simulated activity failure: both modes returned HTTP 502.');

  const rounds = [ ['before', 'after'], ['after', 'before'], ['before', 'after'] ];
  const results = { before: [], after: [] };
  for (let i = 0; i < rounds.length; i++) {
    for (const mode of rounds[i]) {
      const settings = {
        url: `${scenario.apiUrl}/tickets/101/view?mode=${mode}`,
        concurrency: 4,
        timeoutMs: 1000,
      };
      const warm = await runBatch({ ...settings, count: 8, validateResponse: matchesTicketView });
      if (warm.samples.some(sample => !sample.ok)) throw new Error('Invalid warm-up ticket view');
      scenario.reset();
      const measured = await runBatch({ ...settings, count: 24, validateResponse: matchesTicketView });
      const report = summarizeMeasured(measured.samples, measured.elapsedMs);
      const dependency = scenario.snapshot();
      results[mode].push(report);
      console.log(`Round ${i + 1} ${mode}: attempts=${report.attempts}, failures=${report.failures}, ` +
        `p95=${report.p95Ms?.toFixed(1) ?? 'n/a'}ms, ` +
        `throughput=${report.requestsPerSecond.toFixed(1)}/s, downstreamCalls=${dependency.calls}, ` +
        `peakDownstream=${dependency.peakConcurrent}`);
    }
  }
  const allClean = Object.values(results).flat().every(report => report.failures === 0);
  console.log('All measured windows error-free:', allClean);
  console.log('One local shared-process experiment. Compare paired rounds and variability; no production claim.');
} finally {
  await scenario.close();
}
