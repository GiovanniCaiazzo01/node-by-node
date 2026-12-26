import { observeLocalRequests } from './demo-http.mjs';
import { summarizeWindow } from './sli.mjs';

const { samples, elapsedMs } = await observeLocalRequests();
const result = summarizeWindow(samples, { thresholdMs: 30, target: 0.75, elapsedMs });
console.log('Statuses:', samples.map(sample => sample.status).join(', '));
console.log(`Observed: ${result.attempts} attempts, ${result.good} good, ${result.bad} bad`);
console.log(`p95 of successful responses: ${result.p95Ms?.toFixed(1) ?? 'n/a'} ms`);
console.log(`Completed attempts/s: ${result.throughputPerSecond.toFixed(1)}`);
console.log(`Illustrative objective met: ${result.meetsObjective}`);
console.log('Loopback exercise only; timings and compliance may vary.');
