import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cases } from './cases.mjs';

if (process.argv.length !== 3 || !/^[\w.-]+\.mjs$/.test(process.argv[2])) {
  console.error('Usage: node check.mjs <trusted-candidate.mjs>');
  process.exitCode = 2;
} else {
  try {
    const module = await import(pathToFileURL(resolve(process.argv[2])).href);
    if (typeof module.createCorrelation !== 'function') throw new Error('export createCorrelation(options)');
    for (const scenario of cases) {
      try {
        await scenario.run(module.createCorrelation);
      } catch (error) {
        throw new Error(`${scenario.name}: ${error.message}`);
      }
    }
    console.log(`PASS: ${cases.length} correlation, concurrency and privacy scenarios`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
