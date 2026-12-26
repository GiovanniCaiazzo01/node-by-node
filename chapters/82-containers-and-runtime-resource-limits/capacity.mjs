// Linux cgroup v2 cpu.max contains: quota period, or "max period".
function positiveInteger(value) {
  if (!/^\d+$/.test(value)) throw new TypeError('expected a positive integer');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number === 0) {
    throw new RangeError('expected a positive safe integer');
  }
  return number;
}

export function cpuQuotaCores(cpuMax) {
  if (typeof cpuMax !== 'string') throw new TypeError('cpu.max must be text');
  const parts = cpuMax.trim().split(/\s+/);
  if (parts.length !== 2) throw new TypeError('cpu.max must contain quota and period');
  const period = positiveInteger(parts[1]);
  if (parts[0] === 'max') return null;
  return positiveInteger(parts[0]) / period;
}

export function chooseWorkerCount({ availableParallelism, configuredCap, cpuMax }) {
  if (!Number.isSafeInteger(availableParallelism) || availableParallelism < 1) {
    throw new RangeError('availableParallelism must be a positive integer');
  }
  if (!Number.isSafeInteger(configuredCap) || configuredCap < 1) {
    throw new RangeError('configuredCap must be a positive integer');
  }
  // null means we could not read a cgroup v2 CPU quota. It does not prove unlimited CPU.
  const quota = cpuMax === null ? null : cpuQuotaCores(cpuMax);
  const quotaSlots = quota === null ? availableParallelism : Math.max(1, Math.floor(quota));
  return Math.min(availableParallelism, configuredCap, quotaSlots);
}
