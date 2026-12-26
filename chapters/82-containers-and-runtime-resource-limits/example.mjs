import { readFile } from 'node:fs/promises';
import { availableParallelism, cpus } from 'node:os';
import { cpuQuotaCores, chooseWorkerCount } from './capacity.mjs';

async function optionalCgroupFile(path) {
  try { return (await readFile(path, 'utf8')).trim(); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

const cpuMax = await optionalCgroupFile('/sys/fs/cgroup/cpu.max');
const memoryMax = await optionalCgroupFile('/sys/fs/cgroup/memory.max');
const cap = process.env.WORKER_CAP === undefined ? 8 : Number(process.env.WORKER_CAP);
const available = availableParallelism();
const selected = chooseWorkerCount({ availableParallelism: available, configuredCap: cap, cpuMax });
console.log(JSON.stringify({
  node: process.version,
  availableParallelism: available,
  hostLogicalCpusVisible: cpus().length,
  cpuMax: cpuMax ?? 'not available (not necessarily unlimited)',
  cpuQuotaCores: cpuMax === null ? null : cpuQuotaCores(cpuMax),
  memoryMax: memoryMax ?? 'not available',
  processRssBytes: process.memoryUsage().rss,
  chosenWorkerCount: selected,
  note: 'Conservative example policy, not a measured optimal thread count'
}, null, 2));
