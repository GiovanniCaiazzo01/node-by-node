import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs <trusted-candidate.mjs>');
  process.exit(2);
}

try {
  const url = pathToFileURL(resolve(process.argv[2]));
  const { topSelfFrames } = await import(url.href);
  assert.equal(typeof topSelfFrames, 'function');
  const profile = {
    nodes: [
      { id: 10, hitCount: 100, callFrame: { functionName: 'quiet', url: 'file:///src/slow.mjs' } },
      { id: 20, hitCount: 0, callFrame: { functionName: 'hot', url: 'file:///src/slow.mjs' } },
      { id: 30, hitCount: 0, callFrame: { functionName: 'hot', url: 'file:///src/other.mjs' } },
    ],
    samples: [20, 20, 10, 20, 30],
  };
  const answer = topSelfFrames(profile, 3);
  assert.equal(answer.sampleCount, 5);
  assert.deepEqual(answer.frames, [
    { file: 'slow.mjs', functionName: 'hot', samples: 3, percent: 60 },
    { file: 'other.mjs', functionName: 'hot', samples: 1, percent: 20 },
    { file: 'slow.mjs', functionName: 'quiet', samples: 1, percent: 20 },
  ], 'sample counts must come from samples IDs, and same-named functions in separate files must stay separate');
  const groupedProfile = {
    nodes: [
      { id: 1, callFrame: { functionName: 'beta', url: 'file:///src/slow.mjs' } },
      { id: 2, callFrame: { functionName: 'beta', url: 'file:///other/slow.mjs' } },
      { id: 3, callFrame: { functionName: 'alpha', url: 'file:///src/slow.mjs' } },
      { id: 4, callFrame: { functionName: '' } },
      { id: 5, callFrame: { functionName: 'read', url: 'file:///src/middle.mjs' } },
      { id: 6, callFrame: { functionName: 'scan', url: 'file:///src/zeta.mjs' } },
      { id: 7, callFrame: { functionName: 'work', url: 'file:///src/other.mjs' } },
    ],
    samples: [1, 2, 3, 3, 4, 5, 6, 7, 7],
  };
  const groupedFrames = [
    { file: 'other.mjs', functionName: 'work', samples: 2, percent: 22.2 },
    { file: 'slow.mjs', functionName: 'alpha', samples: 2, percent: 22.2 },
    { file: 'slow.mjs', functionName: 'beta', samples: 2, percent: 22.2 },
    { file: '(runtime)', functionName: '(anonymous)', samples: 1, percent: 11.1 },
    { file: 'middle.mjs', functionName: 'read', samples: 1, percent: 11.1 },
    { file: 'zeta.mjs', functionName: 'scan', samples: 1, percent: 11.1 },
  ];
  assert.deepEqual(topSelfFrames(groupedProfile, 20), { sampleCount: 9, frames: groupedFrames },
    'group by basename and function, name missing frames, sort ties and round percentages');
  assert.deepEqual(topSelfFrames(groupedProfile), { sampleCount: 9, frames: groupedFrames.slice(0, 5) },
    'the default limit returns five frames');
  assert.deepEqual(topSelfFrames(groupedProfile, 1), { sampleCount: 9, frames: groupedFrames.slice(0, 1) },
    'an explicit limit truncates frames without changing the full sample count');
  assert.deepEqual(topSelfFrames({ nodes: profile.nodes, samples: [] }), { sampleCount: 0, frames: [] });
  assert.throws(() => topSelfFrames({ ...profile, samples: [99] }), undefined, 'unknown sample ID must be rejected');
  assert.throws(() => topSelfFrames({ ...profile, nodes: [...profile.nodes, profile.nodes[0]] }), undefined,
    'duplicate node ID must be rejected');
  assert.throws(() => topSelfFrames({ nodes: [{ ...profile.nodes[0], id: 1.5 }], samples: [] }), undefined,
    'noninteger node ID must be rejected');
  for (const invalid of [null, { nodes: {}, samples: [] }, { nodes: [], samples: {} },
    { nodes: [{ id: 1, callFrame: { functionName: null } }], samples: [] }]) {
    assert.throws(() => topSelfFrames(invalid), undefined, 'invalid profile shape must be rejected');
  }
  for (const limit of [0, 1.5, 21]) {
    assert.throws(() => topSelfFrames(profile, limit), undefined, 'invalid frame limit must be rejected');
  }
  console.log('PASS: sampled leaf frames, grouping, rounding, limits and profile validation');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
