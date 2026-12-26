import { platform, arch, release } from 'node:os';
import { runExperiment } from './measure.mjs';
import { reviewImprovement } from './solution.mjs';

const evidence = await runExperiment();
console.log(`Environment: ${platform()} ${release()} ${arch()}, Node ${process.version}`);
console.log('Workload: two loopback HTTP servers, GET ticket view, 24 measured requests/mode, 4 clients, 8 warm-ups, 3 alternating pairs; 25 ms synthetic dependency');
for (const [index, { before, after }] of evidence.pairs.entries()) {
  for (const [mode, report] of [['before', before], ['after', after]]) {
    console.log(`Pair ${index + 1} ${mode}: attempts=${report.attempts}, errors=${report.failures}, p95=${report.p95Ms?.toFixed(2) ?? 'n/a'}ms, completions=${report.requestsPerSecond.toFixed(1)}/s, dependencyPeak=${report.peakDownstream}, dependencyCalls=${report.downstreamCalls}`);
  }
}
console.log('Review:', JSON.stringify(reviewImprovement(evidence)));
console.log('These are local closed-loop observations, not a production baseline or automatic release approval.');
