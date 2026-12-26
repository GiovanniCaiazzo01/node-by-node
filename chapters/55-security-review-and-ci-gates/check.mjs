import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { reviewSecurity } from './review.mjs';

const fixturePath = process.argv[2] ?? '../54-integration-and-negative-case-tests/desk-fixture.mjs';
if (process.argv.length > 3 || !fixturePath.endsWith('.mjs')) {
  console.error('Usage: node check.mjs [path-to-fixture.mjs]');
  process.exitCode = 2;
} else {
  try {
    const source = new URL(fixturePath, import.meta.url);
    // The CLI path is a local developer choice; it is not accepted from HTTP input.
    const module = await import(source.protocol === 'file:' ? source.href :
      pathToFileURL(resolve(fixturePath)).href);
    if (typeof module.makeDesk !== 'function') {
      throw new TypeError('candidate must export makeDesk()');
    }
    const checks = await reviewSecurity(module.makeDesk);
    console.log(`PASS: ${checks.length} security boundaries on existing services`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
