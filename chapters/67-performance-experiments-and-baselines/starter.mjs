// Starter: this combines the warm-up and measurement phases.
export function summarizeBaseline({ warmup, measured, elapsedMs }) {
  const all = [...warmup, ...measured];
  const successful = all.filter((sample) => sample.ok).map((sample) => sample.ms).sort((a, b) => a - b);
  const at = (portion) => successful[Math.ceil(portion * successful.length) - 1] ?? null;
  return {
    attempts: all.length,
    successes: successful.length,
    failures: all.length - successful.length,
    errorRate: (all.length - successful.length) / all.length,
    elapsedMs,
    requestsPerSecond: all.length * 1000 / elapsedMs,
    p50Ms: at(0.5),
    p95Ms: at(0.95),
  };
}
