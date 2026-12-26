import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const filename = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(filename ?? '') || filename === 'check.mjs') {
  console.error('Usage: node check.mjs local-answer.mjs (trusted chapter-local file)');
  process.exit(2);
}

try {
  const candidate = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), filename)).href);
  assert.equal(typeof candidate.replacementsNeeded, 'function');
  const decide = candidate.replacementsNeeded;
  const args = (desired, live, remainingRestarts, shuttingDown) => ({ desired, live, remainingRestarts, shuttingDown });
  assert.equal(decide(args(2, 1, 1, true)), 0, 'Shutdown must never restart workers');
  assert.equal(decide(args(2, 1, 0, false)), 0, 'Exhausted restart budget must not fork');
  assert.equal(decide(args(2, 1, 1, false)), 1, 'One missing worker permits one replacement');
  assert.equal(decide(args(4, 1, 2, false)), 2, 'Replacement must stay within the budget');
  assert.equal(decide(args(2, 2, 3, false)), 0, 'Healthy cluster needs no replacement');
  assert.equal(decide(args(32, 0, 40, false)), 32, 'Allow the maximum valid cluster with no live workers');
  assert.throws(() => decide(args(0, 0, 2, false)), RangeError);
  assert.throws(() => decide(args(33, 0, 2, false)), RangeError);
  assert.throws(() => decide(args(2.5, 1, 2, false)), RangeError);
  assert.throws(() => decide(args(2, -1, 2, false)), RangeError);
  assert.throws(() => decide(args(2, 3, 2, false)), RangeError);
  assert.throws(() => decide(args(2, 1, -1, false)), RangeError);
  assert.throws(() => decide(args(2, 1, 1.5, false)), RangeError);
  assert.throws(() => decide(args(2, 1, Number.MAX_SAFE_INTEGER + 1, false)), RangeError);
  assert.throws(() => decide(args(2, 1, 1, 'false')), RangeError);
  assert.throws(() => decide(args(2, 1.5, 1, false)), RangeError);
  console.log('PASS: bounded replacement, shutdown policy and invalid capacity');
} catch (error) {
  console.error('FAIL:', error.message.split('\n')[0]);
  process.exitCode = 1;
}
