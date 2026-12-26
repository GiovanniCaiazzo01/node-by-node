import { parentPort } from 'node:worker_threads';
import { countPrimes } from './prime.js';

// This file runs inside a Worker, with its own JavaScript event loop.
if (!parentPort) throw new Error('prime-worker.js must run in a Worker');

parentPort.on('message', ({ index, limit }) => {
  // The parent validates inputs; the worker checks again at the calculation boundary.
  const count = countPrimes(limit);
  parentPort.postMessage({ index, count });
});
