import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const candidate = process.argv[2];
if (process.argv.length !== 3 || !candidate.endsWith('.mjs')) {
  console.error('Usage: node check.mjs <trusted-local-candidate.mjs>');
  process.exit(2);
}

try {
  // This intentionally imports executable local code; do not pass an untrusted file.
  const { chooseReadyReplica } = await import(pathToFileURL(resolve(candidate)).href);
  assert.equal(typeof chooseReadyReplica, 'function');
  const alpha = { id: 'alpha', ready: true };
  const bravo = { id: 'bravo', ready: true };
  const down = { id: 'down', ready: false };
  const lastCursor = Number.MAX_SAFE_INTEGER;
  const runs = [
    [[alpha, bravo], 0, alpha, 1],
    [[alpha, bravo], 1, bravo, 2],
    [[alpha, down, bravo], 1, bravo, 2],
    [[alpha, down, bravo], 2, alpha, 3],
    [[down, bravo], 0, bravo, 1],
    [[down, bravo], 5, bravo, 6],
    [[down], 2, null, 2],
    [[], 0, null, 0],
    [[alpha], lastCursor - 1, alpha, lastCursor],
    [[down], lastCursor, null, lastCursor],
  ];
  for (const [replicas, cursor, expected, nextCursor] of runs) {
    const result = chooseReadyReplica(Object.freeze(replicas), cursor);
    assert.equal(result?.replica, expected, `return the original replica (or null) for cursor ${cursor}`);
    assert.equal(result?.nextCursor, nextCursor, 'wrong cursor accounting');
  }
  const invalid = [
    ['negative cursor', [alpha], -1],
    ['fractional cursor', [alpha], 1.5],
    ['unsafe cursor', [alpha], lastCursor + 1],
    ['non-array replicas', null, 0],
    ['missing readiness', [{ id: 'unknown' }], 0],
    ['nonstring ID', [{ id: 1, ready: true }], 0],
    ['nonboolean readiness', [{ id: 'unknown', ready: 'yes' }], 0],
    ['empty replica slot', [alpha, , bravo], 0],
  ];
  for (const [label, replicas, cursor] of invalid) {
    assert.throws(() => chooseReadyReplica(replicas, cursor), undefined, `reject ${label}`);
  }
  assert.throws(() => chooseReadyReplica([alpha], lastCursor), RangeError, 'reject a choice when the cursor cannot safely advance');
  console.log(`PASS: ${runs.length} routing scenarios and ${invalid.length + 1} rejection checks`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
