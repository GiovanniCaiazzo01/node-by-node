import { setTimeout as sleep } from 'node:timers/promises';
import { blockFor, observeWindow } from './monitor.mjs';

for (const [label, work] of [
  ['waiting', () => sleep(130)],
  ['blocking', async () => { await sleep(20); blockFor(100); await sleep(10); }],
]) {
  const result = await observeWindow(label, work);
  const ms = value => value === null ? 'no samples' : `${value.toFixed(1)}ms`;
  console.log(`${result.label}: samples=${result.delaySamples}, p95=${ms(result.p95DelayMs)}, max=${ms(result.maxDelayMs)}`);
  console.log(`  event-loop utilization=${result.eluPercent.toFixed(1)}%, process CPU/wall=${result.processCpuPercent.toFixed(1)}%`);
}
console.log('Actual values vary. This is one process, not a service capacity result.');
