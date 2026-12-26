import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exitCode = 2;
} else {
  const { chooseConsumer } = await import(pathToFileURL(resolve(process.argv[2])).href);
  if (typeof chooseConsumer !== 'function') throw new TypeError('Export chooseConsumer');
  const cases = [
    [{ active: [0, 0], localLimit: 2, globalLimit: 3 }, 0],
    [{ active: [1, 0], localLimit: 2, globalLimit: 3 }, 1],
    [{ active: [2, 0], localLimit: 2, globalLimit: 3 }, 1],
    [{ active: [2, 1], localLimit: 2, globalLimit: 3 }, null],
    [{ active: [1, 2], localLimit: 2, globalLimit: 3 }, null],
    [{ active: [1, 1], localLimit: 2, globalLimit: 3 }, 0],
    [{ active: [2, 2], localLimit: 2, globalLimit: 5 }, null],
    [{ active: [2, 1, 0], localLimit: 2, globalLimit: 4 }, 2],
    [{ active: [2, 1], localLimit: 2, globalLimit: 2 }, null],
    [{ active: Array(16).fill(0), localLimit: 2, globalLimit: 3 }, 0],
  ];
  for (const [state, expected] of cases) {
    const actual = chooseConsumer(state);
    if (actual !== expected) throw new Error(`Wrong dispatch for ${JSON.stringify(state)}: expected ${expected}, got ${actual}`);
  }
  const invalid = [
    { active: [0, -1], localLimit: 2, globalLimit: 3 },
    { active: [3, 0], localLimit: 2, globalLimit: 3 },
    { active: [0.5, 0], localLimit: 2, globalLimit: 3 },
    { active: [0, , 0], localLimit: 2, globalLimit: 3 },
    { active: [], localLimit: 2, globalLimit: 3 },
    { active: Array(17).fill(0), localLimit: 2, globalLimit: 3 },
    { active: [0, 0], localLimit: 0, globalLimit: 3 },
    { active: [0, 0], localLimit: 2, globalLimit: 0 },
    { active: [0, 0], localLimit: 2.5, globalLimit: 3 },
    { active: [0, 0], localLimit: 2, globalLimit: 3.5 },
  ];
  for (const state of invalid) {
    let rejected = false;
    try { chooseConsumer(state); } catch (error) { rejected = error instanceof RangeError; }
    if (!rejected) throw new Error(`Expected RangeError for ${JSON.stringify(state)}`);
  }
  console.log(`PASS: ${cases.length} dispatch decisions and ${invalid.length} invalid snapshots`);
}
