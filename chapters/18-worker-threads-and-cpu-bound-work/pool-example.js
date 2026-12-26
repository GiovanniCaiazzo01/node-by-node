import { countPrimes } from './prime.js';
import { runPrimeBatch } from './pool.js';

const limits = [50_000, 70_000, 50_000, 80_000, 70_000];
const expected = limits.map(countPrimes);
const actual = await runPrimeBatch(limits, { size: 2 });
console.log('All results in input order:', JSON.stringify(actual) === JSON.stringify(expected));
console.log('Results:', actual.join(', '));
