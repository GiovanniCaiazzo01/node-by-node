// Lab: fix the unit conversion and keep different metrics separate.
export function summarizeMetrics({ delay, elu, cpu, wallMs }) {
  if (!Number.isFinite(wallMs) || wallMs <= 0) {
    throw new RangeError('wallMs must be a positive finite duration');
  }
  const hasSamples = delay.count > 0;
  return {
    delaySamples: delay.count,
    p95DelayMs: hasSamples ? delay.percentile(95) : null, // BUG: nanoseconds, not milliseconds.
    maxDelayMs: hasSamples ? delay.max : null, // BUG: nanoseconds, not milliseconds.
    eluPercent: elu.utilization * 100,
    processCpuPercent: elu.utilization * 100, // BUG: ELU is not process CPU time.
  };
}
