import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname, sep } from 'node:path';
import { lstatSync, realpathSync } from 'node:fs';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}
const root = realpathSync(dirname(fileURLToPath(import.meta.url)));
const path = resolve(process.argv[2]);
try {
  if (!path.startsWith(root + sep) || !lstatSync(path).isFile() || realpathSync(path) !== path) {
    throw new Error('candidate must be a regular chapter-local file');
  }
} catch {
  console.error('Candidate must be a regular chapter-local file');
  process.exit(2);
}
try {
  const { decideAttempt } = await import(pathToFileURL(path).href);
  assert.equal(typeof decideAttempt, 'function');
  const base = { now: 1200, openedAt: 1000, cooldownMs: 200, probeActive: false };
  const cases = [
    ['closed permits ordinary work', { ...base, phase: 'closed' }, { allow: true, probe: false }],
    ['open blocks early', { ...base, phase: 'open', now: 1199 }, { allow: false, probe: false }],
    ['exact cooldown admits one probe', { ...base, phase: 'open' }, { allow: true, probe: true }],
    ['later time still admits a probe', { ...base, phase: 'open', now: 1201 }, { allow: true, probe: true }],
    ['already-reserved probe is blocked', { ...base, phase: 'open', probeActive: true }, { allow: false, probe: false }],
    ['half-open blocks every other caller', { ...base, phase: 'half-open', probeActive: true }, { allow: false, probe: false }],
    ['half-open stays closed to newcomers', { ...base, phase: 'half-open', probeActive: false }, { allow: false, probe: false }],
    ['time going backwards is not recovery', { ...base, phase: 'open', now: 400 }, { allow: false, probe: false }],
  ];
  for (const [name, input, expected] of cases) {
    assert.deepEqual(decideAttempt(Object.freeze(input)), expected, name);
  }
  const invalid = [
    { ...base, phase: 'neither' },
    { ...base, phase: 'open', cooldownMs: 0 },
    { ...base, phase: 'open', now: NaN },
    { ...base, phase: 'open', openedAt: Infinity },
    { ...base, phase: 'open', cooldownMs: Infinity },
    { ...base, phase: 'open', probeActive: 'yes' },
  ];
  for (const input of invalid) assert.throws(() => decideAttempt(input), undefined, 'invalid state must be rejected');
  console.log(`PASS: ${cases.length} admission decisions and ${invalid.length} invalid states`);
} catch (error) {
  console.error(`FAIL: ${error?.message ?? 'invalid candidate'}`);
  process.exitCode = 1;
}
