import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exitCode = 2;
} else {
  const candidate = await import(pathToFileURL(resolve(process.argv[2])).href);
  const choose = candidate.chooseAdmission;
  if (typeof choose !== 'function') throw new TypeError('Export chooseAdmission');
  const cases = [
    [{ active: 0, queued: 0, size: 2, maxQueued: 2 }, 'start'],
    [{ active: 1, queued: 0, size: 2, maxQueued: 2 }, 'start'],
    [{ active: 3, queued: 16, size: 4, maxQueued: 16 }, 'start'],
    [{ active: 0, queued: 0, size: 1, maxQueued: 0 }, 'start'],
    [{ active: 2, queued: 0, size: 2, maxQueued: 2 }, 'queue'],
    [{ active: 2, queued: 1, size: 2, maxQueued: 2 }, 'queue'],
    [{ active: 2, queued: 2, size: 2, maxQueued: 2 }, 'reject'],
    [{ active: 1, queued: 0, size: 1, maxQueued: 0 }, 'reject'],
  ];
  for (const [state, expected] of cases) {
    const received = choose(state);
    if (received !== expected) throw new Error(JSON.stringify(state) + ': wanted ' + expected + ', got ' + received);
  }
  const invalid = [
    { active: -1, queued: 0, size: 2, maxQueued: 2 },
    { active: 3, queued: 0, size: 2, maxQueued: 2 },
    { active: 1, queued: -1, size: 2, maxQueued: 2 },
    { active: 2, queued: 3, size: 2, maxQueued: 2 },
    { active: 0.5, queued: 0, size: 2, maxQueued: 2 },
    { active: 2, queued: 0.5, size: 2, maxQueued: 2 },
    { active: 0, queued: 0, size: 0, maxQueued: 2 },
    { active: 0, queued: 0, size: 5, maxQueued: 2 },
    { active: 0, queued: 0, size: 2.5, maxQueued: 2 },
    { active: 0, queued: 0, size: 2, maxQueued: -1 },
    { active: 0, queued: 0, size: 2, maxQueued: 17 },
    { active: 0, queued: 0, size: 2, maxQueued: 1.5 },
  ];
  for (const state of invalid) {
    let rejected = false;
    try { choose(state); } catch (error) { rejected = error instanceof RangeError; }
    if (!rejected) throw new Error('Expected RangeError for ' + JSON.stringify(state));
  }
  console.log(`PASS: ${cases.length} decisions and ${invalid.length} invalid states`);
}
