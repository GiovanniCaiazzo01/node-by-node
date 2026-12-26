import { parentPort, workerData } from 'node:worker_threads';
import { countPrimes } from './cpu.mjs';

// This file executes inside a Worker, not on the HTTP/main event loop.
parentPort.postMessage({ count: countPrimes(workerData.limit) });
