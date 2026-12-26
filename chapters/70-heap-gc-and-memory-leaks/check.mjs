import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cases } from './scenarios.mjs';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs <trusted-candidate.mjs>');
  process.exitCode = 2;
} else {
  try {
    const module = await import(pathToFileURL(resolve(process.argv[2])).href);
    if (typeof module.createInFlightTracker !== 'function') {
      throw new Error('export createInFlightTracker(options)');
    }
    for (const scenario of cases) {
      try {
        await scenario.run(module.createInFlightTracker);
      } catch (error) {
        throw new Error(`${scenario.name}: ${error.message}`, { cause: error });
      }
    }
    console.log(`PASS: ${cases.length} ownership, rejection and bound checks`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
