import assert from 'node:assert/strict';

const candidate = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-zA-Z][\w-]*\.mjs$/.test(candidate)) {
  console.error('Usage: node check.mjs starter.mjs');
  process.exit(2);
}
try {
  // Only run a locally authored, trusted candidate. Not a sandbox for hostile code.
  const { assessPoolBudget } = await import(new URL(`./${candidate}`, import.meta.url));
  assert.equal(typeof assessPoolBudget, 'function', 'Expected assessPoolBudget export');
  const over = assessPoolBudget({ poolCount: 3, poolLimit: 10, databaseLimit: 32, reserved: 6 });
  assert.deepEqual(over, { configured: 30, available: 26, fits: false, headroom: -4 }, 'All independent pools must count');
  const exact = assessPoolBudget({ poolCount: 2, poolLimit: 4, databaseLimit: 10, reserved: 2 });
  assert.deepEqual(exact, { configured: 8, available: 8, fits: true, headroom: 0 });
  const under = assessPoolBudget({ poolCount: 1, poolLimit: 3, databaseLimit: 10, reserved: 2 });
  assert.deepEqual(under, { configured: 3, available: 8, fits: true, headroom: 5 });
  const lastSlot = assessPoolBudget({ poolCount: 1, poolLimit: 1, databaseLimit: 10, reserved: 9 });
  assert.deepEqual(lastSlot, { configured: 1, available: 1, fits: true, headroom: 0 }, 'one available connection is a valid budget');
  const max = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(assessPoolBudget({ poolCount: 1, poolLimit: max, databaseLimit: max, reserved: 0 }),
    { configured: max, available: max, fits: true, headroom: 0 }, 'allow zero reserved and an exact safe-integer fit');

  const base = { poolCount: 1, poolLimit: 2, databaseLimit: 10, reserved: 1 };
  for (const [label, changes] of [
    ['zero pool count', { poolCount: 0 }],
    ['fractional pool count', { poolCount: 2.5 }],
    ['negative pool limit', { poolLimit: -1 }],
    ['fractional pool limit', { poolLimit: 2.5 }],
    ['nonpositive database limit', { databaseLimit: 0 }],
    ['unsafe database limit', { databaseLimit: max + 1 }],
    ['negative reserve', { reserved: -1 }],
    ['fractional reserve', { reserved: 0.5 }],
    ['reserve consumes the ceiling', { reserved: 10 }],
    ['reserve exceeds the ceiling', { reserved: 11 }],
    ['configured slots overflow', { poolCount: max }],
  ]) {
    assert.throws(() => assessPoolBudget({ ...base, ...changes }), RangeError, `reject ${label}`);
  }
  console.log('PASS: all pool owners accounted for, headroom and invalid inputs checked');
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
}
