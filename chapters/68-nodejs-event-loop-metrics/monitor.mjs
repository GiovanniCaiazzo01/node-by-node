import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { summarizeMetrics } from './solution.mjs';

// The process runs a single bounded observation; the monitor is always stopped.
export async function observeWindow(label, work) {
  if (typeof label !== 'string' || typeof work !== 'function') {
    throw new TypeError('provide a label and an async or sync work function');
  }
  const delay = monitorEventLoopDelay({ resolution: 10 });
  delay.enable();
  try {
    // Give the interval-based sampler a chance to start before the work begins.
    await sleep(35);
    delay.reset();
    const eluBefore = performance.eventLoopUtilization();
    const cpuBefore = process.cpuUsage();
    const wallStart = performance.now();

    await work();
    // A blocked sampling timer can only record the late wake-up once JS yields.
    await sleep(35);

    const wallMs = performance.now() - wallStart;
    const cpu = process.cpuUsage(cpuBefore);
    const elu = performance.eventLoopUtilization(eluBefore);
    return { label, wallMs, ...summarizeMetrics({ delay, elu, cpu, wallMs }) };
  } finally {
    delay.disable();
  }
}

export function blockFor(ms) {
  if (!Number.isFinite(ms) || ms <= 0 || ms > 200) {
    throw new RangeError('this teaching demo only permits 0 < ms <= 200');
  }
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Intentional, short CPU-bound loop. Do not use this in an HTTP handler.
  }
}
