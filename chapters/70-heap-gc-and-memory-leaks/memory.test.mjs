import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { memoryUsage } from 'node:process';
import { fileURLToPath } from 'node:url';
import { cases } from './scenarios.mjs';
import { createInFlightTracker } from './solution.mjs';

for (const scenario of cases) {
  test(scenario.name, async () => scenario.run(createInFlightTracker));
}

test('real process memory fields are nonnegative byte counts, not additive totals', () => {
  const sample = memoryUsage();
  for (const key of ['rss', 'heapUsed', 'heapTotal', 'external', 'arrayBuffers']) {
    assert.ok(Number.isInteger(sample[key]) && sample[key] >= 0, key);
  }
  assert.ok(sample.arrayBuffers <= sample.external);
});

test('real V8 heap snapshot is generated in a disposable subprocess and removed', () => {
  const run = spawnSync(process.execPath, ['--max-old-space-size=192', fileURLToPath(new URL('./snapshot.mjs', import.meta.url))], {
    encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024,
  });
  assert.equal(run.status, 0, run.stderr || run.error?.message);
  assert.match(run.stdout, /retained=12 snapshotBytes=[1-9]\d*/);
});
