import { cpuQuotaCores } from './capacity.mjs';

// LAB: fix the fractional-quota decision without changing the parser.
export function chooseWorkerCount({ availableParallelism, configuredCap, cpuMax }) {
  const quota = cpuMax === null ? null : cpuQuotaCores(cpuMax);
  const quotaSlots = quota === null ? availableParallelism : Math.max(1, Math.ceil(quota));
  return Math.min(availableParallelism, configuredCap, quotaSlots);
}
