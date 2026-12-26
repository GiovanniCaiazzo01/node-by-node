// Run this script as its own disposable Node.js process. Never use real tickets.
import { mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeHeapSnapshot } from 'node:v8';
import { createInFlightTracker } from './starter.mjs';

const keep = process.argv.length === 3 && process.argv[2] === '--keep';
if (process.argv.length > (keep ? 3 : 2)) {
  console.error('Usage: node snapshot.mjs [--keep]');
  process.exit(2);
}
const dir = keep
  ? join(dirname(fileURLToPath(import.meta.url)), 'snapshots')
  : mkdtempSync(join(tmpdir(), 'node-by-node-heap-'));
mkdirSync(dir, { recursive: true });

try {
  const tracker = createInFlightTracker({ maxInFlight: 50 });
  for (let i = 0; i < 12; i += 1) {
    try {
      await tracker.run(`demo-${i}`, `synthetic-${i}-` + 'x'.repeat(512), async () => {
        throw new Error('intentional');
      });
    } catch { /* Deliberate failed request in the unsafe implementation. */ }
  }
  // Keeping the tracker reachable makes its retained entries visible to inspection.
  globalThis.syntheticRetainedTracker = tracker;
  const file = writeHeapSnapshot(join(dir, 'synthetic.heapsnapshot'));
  console.log(`retained=${tracker.activeIds().length} snapshotBytes=${statSync(file).size}`);
  if (keep) console.log('Snapshot saved in snapshots/; it may expose in-memory data.');
} finally {
  if (!keep) rmSync(dir, { recursive: true, force: true });
}
