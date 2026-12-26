import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}

const cases = [
  [{ availableParallelism: 8, configuredCap: 6, cpuMax: '150000 100000' }, 1],
  [{ availableParallelism: 8, configuredCap: 6, cpuMax: '50000 100000' }, 1],
  [{ availableParallelism: 8, configuredCap: 6, cpuMax: '300000 100000' }, 3],
  [{ availableParallelism: 8, configuredCap: 6, cpuMax: ' 75000\t25000\n' }, 3],
  [{ availableParallelism: 2, configuredCap: 6, cpuMax: '300000 100000' }, 2],
  [{ availableParallelism: 8, configuredCap: 2, cpuMax: '300000 100000' }, 2],
  [{ availableParallelism: 8, configuredCap: 2, cpuMax: 'max 100000' }, 2],
  [{ availableParallelism: 2, configuredCap: 6, cpuMax: 'max 25000' }, 2],
  [{ availableParallelism: 8, configuredCap: 6, cpuMax: null }, 6],
  [{ availableParallelism: 2, configuredCap: 6, cpuMax: null }, 2],
];
const invalid = [
  { availableParallelism: 0, configuredCap: 4, cpuMax: null },
  { availableParallelism: 4, configuredCap: 0, cpuMax: null },
  { availableParallelism: 2.5, configuredCap: 4, cpuMax: null },
  { availableParallelism: 4, configuredCap: 2.5, cpuMax: null },
  { availableParallelism: Number.MAX_SAFE_INTEGER + 1, configuredCap: 4, cpuMax: null },
  { availableParallelism: 4, configuredCap: Number.MAX_SAFE_INTEGER + 1, cpuMax: null },
  { availableParallelism: 4, configuredCap: 4, cpuMax: 'invalid' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: '0 100000' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: '100000 0' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: 'max 0' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: 'max 1.5' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: 'max 9007199254740992' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: '9007199254740992 100000' },
  { availableParallelism: 4, configuredCap: 4, cpuMax: '100000 100000 extra' },
];
try {
  const { chooseWorkerCount } = await import(pathToFileURL(resolve(process.argv[2])).href);
  if (typeof chooseWorkerCount !== 'function') throw new Error('export chooseWorkerCount');
  for (const [input, expected] of cases) {
    const actual = chooseWorkerCount(input);
    if (actual !== expected) throw new Error(`case ${JSON.stringify(input)}: expected ${expected}, got ${actual}`);
  }
  for (const input of invalid) {
    let rejected = false;
    try { chooseWorkerCount(input); } catch { rejected = true; }
    if (!rejected) throw new Error(`invalid state accepted: ${JSON.stringify(input)}`);
  }
  console.log(`PASS ${cases.length} decisions and ${invalid.length} invalid inputs`);
} catch (error) {
  console.error('FAIL', error.message);
  process.exitCode = 1;
}
