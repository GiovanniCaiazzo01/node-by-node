// A conservative exercise gate, NOT an automatic production deployment decision.
export function reviewImprovement(evidence, { maxPeak = 8 } = {}) {
  if (!evidence || typeof evidence !== 'object' || !Array.isArray(evidence.pairs)) {
    throw new TypeError('evidence must contain a pairs array');
  }
  if (!Number.isSafeInteger(maxPeak) || maxPeak < 1) throw new RangeError('maxPeak must be positive');
  if (typeof evidence.contractChecked !== 'boolean' || typeof evidence.failureChecked !== 'boolean') {
    throw new TypeError('contractChecked and failureChecked must be booleans');
  }
  const reasons = new Set();
  if (!evidence.contractChecked) reasons.add('contract_unchecked');
  if (!evidence.failureChecked) reasons.add('failure_path_unchecked');
  if (evidence.pairs.length < 3) reasons.add('insufficient_pairs');

  let referenceSettings;
  const gains = [];
  for (const pair of evidence.pairs) {
    if (!pair || typeof pair !== 'object') throw new TypeError('each pair must be an object');
    const [before, after] = [pair.before, pair.after];
    for (const report of [before, after]) {
      if (!report || typeof report !== 'object' || !report.settings || typeof report.settings !== 'object') {
        throw new TypeError('each report needs settings and measurements');
      }
      const { attempts, failures, p95Ms, requestsPerSecond, peakDownstream } = report;
      if (!Number.isSafeInteger(attempts) || attempts < 1 || !Number.isSafeInteger(failures) ||
          failures < 0 || failures > attempts ||
          !Number.isFinite(requestsPerSecond) || requestsPerSecond <= 0 ||
          !Number.isSafeInteger(peakDownstream) || peakDownstream < 0 ||
          !((p95Ms === null && failures === attempts) || (Number.isFinite(p95Ms) && p95Ms >= 0))) {
        throw new TypeError('invalid attempts, failures, p95, completion rate or downstream peak');
      }
      const s = report.settings;
      if (s.method !== 'GET' || s.path !== '/tickets/101/view' ||
          !Number.isSafeInteger(s.count) || s.count < 1 ||
          !Number.isSafeInteger(s.concurrency) || s.concurrency < 1 ||
          !Number.isSafeInteger(s.dependencyDelayMs) || s.dependencyDelayMs < 1 || s.dependencyDelayMs > 200 ||
          !Number.isSafeInteger(s.timeoutMs) || s.timeoutMs < 1 ||
          !Number.isSafeInteger(s.warmup) || s.warmup < 0) {
        throw new TypeError('invalid workload settings');
      }
      if (s.count !== attempts || attempts < 24) reasons.add('insufficient_attempts');
      const key = JSON.stringify([s.method, s.path, s.dependencyDelayMs, s.count, s.warmup, s.concurrency, s.timeoutMs]);
      if (referenceSettings === undefined) referenceSettings = key;
      if (key !== referenceSettings) reasons.add('workload_mismatch');
      if (failures > 0) reasons.add('observed_failures');
      if (peakDownstream > maxPeak) reasons.add('downstream_budget_exceeded');
    }
    if (before.p95Ms === null || after.p95Ms === null || before.p95Ms <= 0 || after.p95Ms >= before.p95Ms) {
      reasons.add('p95_not_better_in_every_pair');
    } else {
      gains.push((before.p95Ms - after.p95Ms) / before.p95Ms * 100);
    }
    // Do not celebrate better latency if this candidate completes much less work.
    if (after.requestsPerSecond < before.requestsPerSecond * 0.9) reasons.add('completion_rate_regressed');
  }
  // A median of an even number of pairs is the average of the two middle
  // reductions, not the upper-middle reduction. Decide before rounding.
  const pairedGainsValid = gains.length === evidence.pairs.length && gains.length > 0;
  const orderedGains = pairedGainsValid ? [...gains].sort((a, b) => a - b) : [];
  const middle = Math.floor(orderedGains.length / 2);
  const medianGain = !pairedGainsValid ? null
    : orderedGains.length % 2 === 1 ? orderedGains[middle]
    : (orderedGains[middle - 1] + orderedGains[middle]) / 2;
  if (medianGain !== null && medianGain < 10) reasons.add('gain_below_exercise_threshold');
  const medianP95ReductionPct = medianGain === null ? null : Number(medianGain.toFixed(1));
  return { decision: reasons.size === 0 ? 'promising' : 'inconclusive', reasons: [...reasons], medianP95ReductionPct };
}
