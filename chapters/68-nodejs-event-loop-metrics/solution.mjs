// Reference answer for the chapter 68 lab. Pure arithmetic, no sampling here.
export function summarizeMetrics({ delay, elu, cpu, wallMs }) {
  if (!Number.isFinite(wallMs) || wallMs <= 0) {
    throw new RangeError('wallMs must be a positive finite duration');
  }
  if (!Number.isInteger(delay.count) || delay.count < 0) {
    throw new RangeError('delay.count must be a nonnegative integer');
  }
  const hasSamples = delay.count > 0;
  return {
    delaySamples: delay.count,
    p95DelayMs: hasSamples ? delay.percentile(95) / 1_000_000 : null,
    maxDelayMs: hasSamples ? delay.max / 1_000_000 : null,
    eluPercent: elu.utilization * 100,
    processCpuPercent: (cpu.user + cpu.system) / (wallMs * 1_000) * 100,
  };
}
