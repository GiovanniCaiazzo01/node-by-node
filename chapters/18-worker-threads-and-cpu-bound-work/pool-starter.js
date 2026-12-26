import { Worker } from 'node:worker_threads';

// Extend Chapter 18: reuse up to `size` Workers for one bounded batch.
// Accept the trusted makeWorker test seam; handle cancellation and failures.
export async function runPrimeBatch(limits, {
  size = 2,
  signal,
  makeWorker = () => new Worker(new URL('./prime-worker.js', import.meta.url)),
} = {}) {
  throw new Error('Complete the bounded Worker-pool lab');
}
