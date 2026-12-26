import { stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const filename = process.argv[2];
if (process.argv.length !== 3 || !filename) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}
const candidate = pathToFileURL(resolve(filename));
const answerFile = await stat(candidate).catch(() => null);
if (!answerFile?.isFile() || candidate.href === import.meta.url) {
  console.error('SETUP: provide an existing answer module');
  process.exit(2);
}

const settings = { method: 'GET', path: '/tickets/101/view', dependencyDelayMs: 25, count: 24, warmup: 8, concurrency: 4, timeoutMs: 1000 };
function pair(b = 80, a = 50, peak = 8) {
  return {
    before: { settings: { ...settings }, attempts: 24, failures: 0, p95Ms: b, requestsPerSecond: 80, peakDownstream: 4 },
    after: { settings: { ...settings }, attempts: 24, failures: 0, p95Ms: a, requestsPerSecond: 100, peakDownstream: peak },
  };
}
const good = () => ({ contractChecked: true, failureChecked: true, pairs: [pair(80, 50), pair(90, 53), pair(84, 48)] });
try {
  // Only import a trusted, locally reviewed candidate: imports execute code.
  const { reviewImprovement } = await import(candidate.href);
  assert.equal(typeof reviewImprovement, 'function');
  const verify = (sample, decision, options) => {
    const report = reviewImprovement(sample, options);
    assert.equal(report.decision, decision, `Expected ${decision}`);
    assert.ok(report.medianP95ReductionPct === null || Number.isFinite(report.medianP95ReductionPct),
      'median reduction must be finite or null');
    assert.ok(Array.isArray(report.reasons) && [...report.reasons].every(reason =>
      typeof reason === 'string' && reason.trim() !== ''), 'reasons must be an array of non-blank strings');
    if (decision === 'inconclusive') assert.ok(report.reasons.length > 0, 'inconclusive evidence needs a reason');
    return report;
  };
  const promising = verify(good(), 'promising');
  verify({ ...good(), contractChecked: false }, 'inconclusive');
  assert.equal(promising.medianP95ReductionPct, 41.1, 'use the middle of the three reductions');
  const large = { ...good(), pairs: [pair(1e308, 5e307), pair(1e308, 5e307), pair(1e308, 5e307)] };
  assert.equal(verify(large, 'promising').medianP95ReductionPct, 50, 'finite latency inputs must produce a finite reduction');
  // With four pairs, taking the upper middle would falsely pass this gate:
  // reductions 2%, 3%, 15%, 20% have a true median of 9%.
  const evenWeak = { ...good(), pairs: [pair(100, 98), pair(100, 97), pair(100, 85), pair(100, 80)] };
  assert.equal(verify(evenWeak, 'inconclusive').medianP95ReductionPct, 9);
  const evenBoundary = { ...good(), pairs: [pair(100, 92), pair(100, 91), pair(100, 89), pair(100, 88)] };
  assert.equal(verify(evenBoundary, 'promising').medianP95ReductionPct, 10);
  const roundsUp = { ...good(), pairs: [pair(100, 90.04), pair(100, 90.04), pair(100, 90.04)] };
  verify(roundsUp, 'inconclusive');
  verify({ ...good(), failureChecked: false }, 'inconclusive');
  const errors = good(); errors.pairs[1].after.failures = 2;
  verify(errors, 'inconclusive');
  errors.pairs[1].after.failures = 24;
  errors.pairs[1].after.p95Ms = null;
  assert.equal(verify(errors, 'inconclusive').medianP95ReductionPct, null, 'all-failure latency is not zero');
  const budget = good(); budget.pairs[0].after.peakDownstream = 9;
  verify(budget, 'inconclusive');
  verify(budget, 'promising', { maxPeak: 9 });
  const baselineBudget = good(); baselineBudget.pairs[0].before.peakDownstream = 9;
  verify(baselineBudget, 'inconclusive');
  const mismatch = good(); mismatch.pairs[0].after.settings.concurrency = 8;
  verify(mismatch, 'inconclusive');
  const differentPair = good();
  differentPair.pairs[1].before.settings.warmup = differentPair.pairs[1].after.settings.warmup = 10;
  verify(differentPair, 'inconclusive');
  const slow = good(); slow.pairs[1].after.p95Ms = 95;
  verify(slow, 'inconclusive');
  const throughput = good(); throughput.pairs[2].after.requestsPerSecond = 50;
  verify(throughput, 'inconclusive');
  throughput.pairs[2].after.requestsPerSecond = 72;
  verify(throughput, 'promising'); // Exactly 90% of the baseline's 80 attempts per second.
  const short = good(); short.pairs.pop();
  verify(short, 'inconclusive');
  const small = good();
  for (const { before, after } of small.pairs) {
    before.settings.count = before.attempts = 12;
    after.settings.count = after.attempts = 12;
  }
  verify(small, 'inconclusive');
  assert.throws(() => reviewImprovement(null), TypeError);
  const malformed = good(); malformed.pairs[0].after.failures = -1;
  assert.throws(() => reviewImprovement(malformed), TypeError);
  assert.throws(() => reviewImprovement(good(), { maxPeak: 0 }), RangeError);
  console.log('PASS: comparable-workload, even-pair median, correctness, failure and saturation checks');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
