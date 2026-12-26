// A request-based summary. Only completed dependency attempts have phase timings.
function p95(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

export function summarizePressure(attempts) {
  if (!Array.isArray(attempts) || attempts.length === 0) {
    throw new TypeError('Expected at least one attempt');
  }
  const completed = [];
  let failures = 0;
  let overloads = 0;
  let successes = 0;
  for (const attempt of attempts) {
    if (!attempt || !['ok', 'failed', 'overloaded'].includes(attempt.outcome)) {
      throw new TypeError('Invalid attempt outcome');
    }
    if (attempt.outcome === 'overloaded') {
      overloads++;
      if ('queueMs' in attempt || 'serviceMs' in attempt) {
        throw new TypeError('Rejected work has no dependency timings');
      }
      continue;
    }
    const { queueMs, serviceMs } = attempt;
    if (![queueMs, serviceMs].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)) {
      throw new TypeError('Completed work needs nonnegative finite phase timings');
    }
    completed.push(attempt);
    if (attempt.outcome === 'ok') successes++;
    else failures++;
  }
  return {
    offered: attempts.length, completed: completed.length,
    successes, failures, overloads,
    p95QueueMs: p95(completed.map(x => x.queueMs)),
    p95ServiceMs: p95(completed.map(x => x.serviceMs)),
    p95TotalMs: p95(completed.map(x => x.queueMs + x.serviceMs)),
  };
}
