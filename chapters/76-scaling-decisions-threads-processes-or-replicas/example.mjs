import { countPrimes } from './cpu.mjs';
import { runCpuWorker, startReplica, requestReplica, stopReplica } from './topologies.mjs';
import { assessPoolBudget } from './solution.mjs';

const expected = countPrimes(50_000);
const actual = await runCpuWorker(50_000);
if (expected !== actual) throw new Error('Worker changed the result');
console.log(`CPU result matches: ${actual === expected} (${actual} primes)`);

const a = startReplica();
const b = startReplica();
try {
  const a1 = await requestReplica(a);
  const a2 = await requestReplica(a);
  const b1 = await requestReplica(b);
  if (a1.pid === b1.pid || a1.handled !== 1 || a2.handled !== 2 || b1.handled !== 1) {
    throw new Error('Expected independent process-local counters');
  }
  console.log(`Separate processes: ${a1.pid !== b1.pid}; counters A=${a2.handled}, B=${b1.handled}`);
} finally { await Promise.all([stopReplica(a), stopReplica(b)]); }

const budget = assessPoolBudget({ poolCount: 3, poolLimit: 10, databaseLimit: 32, reserved: 6 });
console.log(`Configured pool slots: ${budget.configured}; available: ${budget.available}; fits: ${budget.fits}`);
