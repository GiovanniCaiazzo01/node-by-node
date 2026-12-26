// Deliberately wrong: a fast error is counted as a good user request.
export function summarizeWindow(samples, { thresholdMs, target, elapsedMs }) {
  const good = samples.filter(({ status, durationMs }) =>
    (status >= 200 && status < 300) || durationMs <= thresholdMs).length;
  const allowedBad = samples.length - Math.ceil(target * samples.length);
  return {
    attempts: samples.length, good,
    bad: samples.length - good,
    budgetRemaining: allowedBad - (samples.length - good),
    meetsObjective: samples.length - good <= allowedBad,
  };
}
