import { runHttpDemo } from './demo-http.mjs';

const result = await runHttpDemo();
const calls = result.spans.filter(span => span.service === 'api' && span.name === 'api.ticket' && span.status === 'ok');
const joined = result.spans.filter(span => span.service === 'lookup')
  .every(span => calls.some(parent => parent.traceId === span.traceId && parent.spanId === span.parentSpanId));
console.log(`HTTP statuses: ${result.statuses.join(', ')}`);
console.log(`downstream spans linked to API parents: ${joined}`);
console.log(`metric series: ${result.metrics.series.length}`);
console.log('All IDs and timings are generated for this run, not a benchmark.');
