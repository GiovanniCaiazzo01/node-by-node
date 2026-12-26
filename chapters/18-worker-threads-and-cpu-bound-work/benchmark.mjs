import { performance } from 'node:perf_hooks';
import { countPrimes } from './prime.js';
import { runPrimeJob } from './runner.js';
import { runPrimeBatch } from './pool.js';

// This is a small, repeatable observation—not a throughput or latency guarantee.
// Every strategy processes the same inputs and verifies the same output.
const limits = Array.from({ length: 8 }, () => 120_000);
const expected = limits.map(countPrimes);
const strategies = [
  ['main thread (sequential)', async () => limits.map(countPrimes)],
  ['fresh Worker per job (sequential)', async () => {
    const outputs = [];
    for (const limit of limits) outputs.push(await runPrimeJob(limit));
    return outputs;
  }],
  ['2 reusable Workers per batch', () => runPrimeBatch(limits, { size: 2 })],
];
console.log(`Node ${process.version}; ${process.platform}/${process.arch}; ${limits.length} identical jobs; limit=${limits[0]}`);
for (const [label, execute] of strategies) {
  const samples = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const start = performance.now();
    const result = await execute();
    samples.push(performance.now() - start);
    if (JSON.stringify(result) !== JSON.stringify(expected)) throw new Error(`Wrong results: ${label}`);
  }
  const median = [...samples].sort((a, b) => a - b)[1];
  console.log(`${label}: median ${median.toFixed(1)} ms; runs ${samples.map((ms) => ms.toFixed(1)).join(', ')} ms`);
}
