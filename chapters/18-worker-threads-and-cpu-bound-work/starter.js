import { Worker } from 'node:worker_threads';

// Use new Worker(new URL('./prime-worker.js', import.meta.url)).
// Send { index: 0, limit }, await { index: 0, count }, and clean up.
export async function runPrimeJob(limit, { makeWorker } = {}) {
  throw new Error('Complete the single-Worker lab');
}
