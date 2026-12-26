// A small request-based SLI model. This is not a monitoring backend.
export function summarizeWindow(samples, { thresholdMs, target, elapsedMs }) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new RangeError('Provide at least one measured request');
  }
  if (!Number.isFinite(thresholdMs) || thresholdMs <= 0 ||
      !Number.isFinite(target) || target <= 0 || target > 1 ||
      !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    throw new RangeError('Use positive durations and a target in (0, 1]');
  }
  const successDurations = [];
  let good = 0;
  let errors = 0;
  for (const { status, durationMs } of samples) {
    if (!Number.isInteger(status) || status < 100 || status > 599 ||
        !Number.isFinite(durationMs) || durationMs < 0) {
      throw new RangeError('Invalid HTTP status or request duration');
    }
    const success = status >= 200 && status < 300;
    if (success) successDurations.push(durationMs);
    else errors++;
    if (success && durationMs <= thresholdMs) good++;
  }
  successDurations.sort((a, b) => a - b);
  const rank = (p) => successDurations.length === 0
    ? null : successDurations[Math.ceil(p * successDurations.length) - 1];
  const total = samples.length;
  // A decimal target may round slightly above a whole request when multiplied:
  // 0.28 * 25 is 7.000000000000001 in JavaScript, not exactly 7.
  // Check the neighboring whole counts against the actual good-request ratio.
  let requiredGood = Math.ceil(target * total);
  if (requiredGood > 0 && (requiredGood - 1) / total >= target) requiredGood--;
  if (requiredGood / total < target) requiredGood++;
  const allowedBad = total - requiredGood;
  const bad = total - good;
  return {
    attempts: total, good, bad, errors,
    goodRatio: good / total,
    errorRate: errors / total,
    throughputPerSecond: total * 1000 / elapsedMs,
    p50Ms: rank(0.50), p95Ms: rank(0.95), p99Ms: rank(0.99),
    allowedBad, budgetRemaining: allowedBad - bad,
    meetsObjective: bad <= allowedBad,
  };
}
