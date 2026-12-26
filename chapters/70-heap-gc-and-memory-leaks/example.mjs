import { memoryUsage } from 'node:process';
import { createInFlightTracker as createBroken } from './starter.mjs';
import { createInFlightTracker as createFixed } from './solution.mjs';

function sample(label, count, tracker) {
  const { heapUsed, rss, external, arrayBuffers } = memoryUsage();
  console.log(`${label} after ${count}: active=${tracker.activeIds().length} ` +
    `heapUsedKiB=${Math.round(heapUsed / 1024)} rssMiB=${(rss / 1048576).toFixed(1)} ` +
    `externalKiB=${Math.round(external / 1024)} arrayBuffersKiB=${Math.round(arrayBuffers / 1024)}`);
}

async function demonstrate(label, create) {
  const tracker = create({ maxInFlight: 200 });
  sample(label, 0, tracker);
  for (let i = 1; i <= 90; i += 1) {
    // Each new request has its own text; every third request rejects.
    const payload = `T-${i}:` + 'x'.repeat(2048);
    try {
      await tracker.run(`request-${i}`, payload, async () => {
        if (i % 3 === 0) throw new Error('temporary failure');
        return 'ok';
      });
    } catch { /* The workload intentionally includes failed requests. */ }
    if (i % 30 === 0) sample(label, i, tracker);
  }
}

await demonstrate('broken', createBroken);
await demonstrate('fixed', createFixed);
console.log('Memory readings are observations, not a deterministic leak verdict.');
