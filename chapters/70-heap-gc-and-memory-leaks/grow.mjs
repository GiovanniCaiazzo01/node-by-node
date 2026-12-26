// Run with: node --expose-gc grow.mjs
// Collect garbage before each reading, so what remains is what the program still references.
import { createInFlightTracker as leaky } from './starter.mjs';
import { createInFlightTracker as fixed } from './solution.mjs';

if (typeof globalThis.gc !== 'function') {
  console.error('Usage: node --expose-gc grow.mjs');
  process.exit(2);
}

for (const [name, create] of [['leaky', leaky], ['fixed', fixed]]) {
  const tracker = create({ maxInFlight: 1000 });
  globalThis.gc();
  const baseline = process.memoryUsage().heapUsed;
  for (let batch = 1; batch <= 4; batch += 1) {
    for (let i = 0; i < 200; i += 1) {
      const note = Buffer.alloc(8000, 'x').toString('latin1');
      await tracker.run(`b${batch}-${i}`, note, async () => { throw new Error('lookup failed'); }).catch(() => {});
    }
    globalThis.gc();
    const grownKiB = Math.round((process.memoryUsage().heapUsed - baseline) / 1024);
    console.log(`${name} after ${batch * 200} failures: retained=${tracker.activeIds().length} growth=${grownKiB} KiB`);
  }
}
