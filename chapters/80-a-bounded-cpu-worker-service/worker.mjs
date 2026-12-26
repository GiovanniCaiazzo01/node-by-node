import { parentPort } from 'node:worker_threads';
import { countPrimes } from './prime.mjs';

if (!parentPort) throw new Error('This module must run in a Worker');

parentPort.on('message', ({ id, limit }) => {
  // The parent validates requests; this remains a private message protocol.
  parentPort.postMessage({ id, count: countPrimes(limit) });
});
