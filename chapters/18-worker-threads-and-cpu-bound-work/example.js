import { countPrimes } from './prime.js';
import { runPrimeJob } from './runner.js';

const limit = 50_000;
const onMainThread = countPrimes(limit);
const inWorker = await runPrimeJob(limit);
console.log('Same result:', onMainThread === inWorker);
console.log('Primes up to 50,000:', inWorker);
