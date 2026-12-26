import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exitCode = 2;
} else {
  try {
    // Import only a local candidate that you trust: imports execute code.
    const { routeDecision } = await import(pathToFileURL(resolve(process.argv[2])).href);
    assert.equal(typeof routeDecision, 'function');
    const cases = [
      ['serving', 'live', 200, false],
      ['serving', 'ready', 200, false],
      ['serving', 'ticket', 200, true],
      ['draining', 'live', 200, false],
      ['draining', 'ready', 503, false],
      ['draining', 'ticket', 503, false],
    ];
    for (const [phase, route, status, admit] of cases) {
      assert.deepEqual(routeDecision({ phase, route }), { status, admit }, `${phase}/${route}`);
    }
    for (const args of [undefined, {}, { phase: 'closed', route: 'ready' },
      { phase: 'serving', route: 'unknown' }, { phase: '', route: 'ticket' },
      { phase: 'draining', route: null }]) {
      assert.throws(() => routeDecision(args), RangeError);
    }
    console.log(`PASS: ${cases.length} decisions and 6 invalid inputs`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
