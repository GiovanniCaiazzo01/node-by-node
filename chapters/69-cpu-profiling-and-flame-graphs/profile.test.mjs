import test from 'node:test';
import assert from 'node:assert/strict';
import { topSelfFrames } from './solution.mjs';
import { runWorkload, normalizeTitle, scanOnce, scanRepeatedly } from './workload.mjs';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const frame = (id, name, url) => ({ id, callFrame: { functionName: name, url } });
test('uses sample IDs, not node hitCount or array order', () => {
  const got = topSelfFrames({ nodes: [
    { ...frame(1, 'cold', 'file:///tmp/a.mjs'), hitCount: 100 },
    { ...frame(2, 'hot', 'file:///tmp/a.mjs'), hitCount: 0 },
  ], samples: [2, 2, 2, 1] });
  assert.equal(got.sampleCount, 4);
  assert.deepEqual(got.frames[0], { file: 'a.mjs', functionName: 'hot', samples: 3, percent: 75 });
});
test('does not conflate functions from different files', () => {
  const got = topSelfFrames({ nodes: [frame(1, 'work', 'file:///a/x.mjs'), frame(2, 'work', 'file:///b/y.mjs')], samples: [1, 2] });
  assert.equal(got.frames.length, 2);
});
test('empty samples do not imply zero-time hotspot', () => {
  assert.deepEqual(topSelfFrames({ nodes: [frame(1, 'a', '')], samples: [] }), { sampleCount: 0, frames: [] });
});
test('rejects invalid sample IDs and duplicate node IDs', () => {
  assert.throws(() => topSelfFrames({ nodes: [frame(1, 'a', '')], samples: [2] }), /unknown/);
  assert.throws(() => topSelfFrames({ nodes: [frame(1, 'a', ''), frame(1, 'b', '')], samples: [] }), /duplicate/);
});
test('validates input and limit', () => {
  assert.throws(() => topSelfFrames({ nodes: {} }), /expected/);
  assert.throws(() => topSelfFrames({ nodes: [], samples: [] }, 0), /limit/);
});
test('both algorithms agree without changing ticket ownership data', () => {
  const titles = ['Ticket 7 for OWNER', 'Review 8', 'Ticket 1 owner'];
  const terms = ['ticket', 'owner'];
  assert.equal(scanRepeatedly(titles, terms), 2);
  assert.equal(scanOnce(titles, terms), 2);
  assert.equal(normalizeTitle(' Príority—Ticket '), ' príority ticket ');
  assert.equal(runWorkload('repeated', 1).matches, runWorkload('once', 1).matches);
  assert.throws(() => runWorkload('repeated', 1_000), /rounds/);
});
test('real V8 --cpu-prof creates a readable nonempty CPU sample profile', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'node-by-node-ch69-test-')));
  try {
    const script = join(dir, 'workload #sample.mjs');
    copyFileSync(new URL('./workload.mjs', import.meta.url), script);
    const run = spawnSync(process.execPath, ['--cpu-prof', `--cpu-prof-dir=${dir}`, '--cpu-prof-name=run.cpuprofile', script, 'repeated'], {
      timeout: 30_000, encoding: 'utf8', maxBuffer: 100_000,
    });
    assert.equal(run.error, undefined);
    assert.equal(run.status, 0, run.stderr);
    const profiles = readdirSync(dir).filter((p) => p.endsWith('.cpuprofile'));
    assert.equal(profiles.length, 1);
    const profile = JSON.parse(readFileSync(join(dir, profiles[0]), 'utf8'));
    assert.ok(topSelfFrames(profile).sampleCount > 0);
    assert.match(run.stdout, /mode=repeated matches=120000/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
