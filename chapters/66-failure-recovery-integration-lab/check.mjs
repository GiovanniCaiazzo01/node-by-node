import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { scenarios } from './scenarios.mjs';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exitCode = 2;
} else {
  try {
    const path = resolve(process.argv[2]);
    const { createRecoveryCycle } = await import(pathToFileURL(path).href);
    if (typeof createRecoveryCycle !== 'function') throw new Error('candidate must export createRecoveryCycle');
    for (const { name, run } of scenarios) {
      try { await run(createRecoveryCycle); }
      catch (error) { throw new Error(`${name}: ${error.message}`); }
    }
    console.log(`PASS: ${scenarios.length} recovery and failure-boundary scenarios`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
