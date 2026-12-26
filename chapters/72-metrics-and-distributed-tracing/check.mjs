import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { verifyMetrics } from './cases.mjs';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs <candidate.mjs>');
  process.exitCode = 2;
} else {
  try {
    const candidate = await import(pathToFileURL(resolve(process.argv[2])).href);
    verifyMetrics(candidate.createRequestMetrics);
    console.log('PASS: bounded labels, counters, exclusive buckets and invalid-input checks');
  } catch (error) {
    console.error('FAIL:', error instanceof Error ? error.message : 'candidate rejected');
    process.exitCode = 1;
  }
}
