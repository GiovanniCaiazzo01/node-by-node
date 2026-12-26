/** Summarize one measured phase. Warm-up requests are deliberately not accepted here. */
export function summarizeMeasured(samples, elapsedMs) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new RangeError('measured samples must be a nonempty array');
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    throw new RangeError('elapsedMs must be positive and finite');
  }

  const successful = [];
  let failed = 0;
  for (const sample of samples) {
    if (typeof sample?.ok !== 'boolean' || !Number.isFinite(sample.ms) || sample.ms < 0) {
      throw new TypeError('each sample needs a boolean ok and a nonnegative finite ms');
    }
    if (sample.ok) successful.push(sample.ms);
    else failed += 1;
  }

  successful.sort((a, b) => a - b);
  const percentile = (p) => successful.length === 0
    ? null
    : successful[Math.ceil(p * successful.length) - 1];

  return {
    attempts: samples.length,
    successes: successful.length,
    failures: failed,
    errorRate: failed / samples.length,
    elapsedMs,
    requestsPerSecond: samples.length * 1000 / elapsedMs,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
  };
}
