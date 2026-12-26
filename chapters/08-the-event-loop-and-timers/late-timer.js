import { performance } from 'node:perf_hooks';

console.log('1. Schedule a timer');
setTimeout(() => console.log('3. Timer callback runs'), 0);

// This intentionally blocks JavaScript for roughly 30 ms, as a small demo.
// Do not use a busy loop like this inside an HTTP request handler.
const stopAt = performance.now() + 30;
while (performance.now() < stopAt) {
  // No opportunity for the event loop to run the timer callback here.
}

console.log('2. Synchronous work finishes');
