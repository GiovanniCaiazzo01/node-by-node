import { stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requiredScenarios } from './blueprint.mjs';

const filename = process.argv[2];
if (process.argv.length !== 3 || !filename) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}
const candidate = pathToFileURL(resolve(filename));
const answerFile = await stat(candidate).catch(() => null);
if (!answerFile?.isFile() || candidate.href === import.meta.url) {
  console.error('SETUP: provide an existing answer module');
  process.exit(2);
}

const good = requiredScenarios.map(scenario => ({ scenario, result: 'pass' }));

try {
  // Use only your own or reviewed candidate files: dynamic imports run code.
  const { reviewCoverage } = await import(candidate.href);
  assert.equal(typeof reviewCoverage, 'function');
  const review = observations => reviewCoverage(structuredClone(observations));

  assert.deepEqual(review(good), { ready: true, incomplete: [] }, 'all scenarios pass');
  const missingRefusal = good.filter(item => item.scenario !== 'other-owner-404');
  assert.deepEqual(review(missingRefusal), {
    ready: false, incomplete: ['other-owner-404'],
  }, 'missing cross-owner negative test cannot pass review');
  for (const scenario of requiredScenarios) {
    const missing = good.filter(item => item.scenario !== scenario);
    const failed = good.map(item => item.scenario === scenario ? { ...item, result: 'fail' } : item);
    const incomplete = { ready: false, incomplete: [scenario] };
    assert.deepEqual(review(missing), incomplete, `missing scenario: ${scenario}`);
    assert.deepEqual(review(failed), incomplete, `failed scenario: ${scenario}`);
  }
  const mixed = good.flatMap((item, index) => index % 3 === 2 ? []
    : [{ ...item, result: index % 3 === 1 ? 'fail' : 'pass' }]).reverse();
  assert.deepEqual(review(mixed), {
    ready: false, incomplete: requiredScenarios.filter((_, index) => index % 3 !== 0),
  }, 'report missing and failed scenarios in blueprint order');
  assert.deepEqual(review([]), {
    ready: false, incomplete: [...requiredScenarios],
  }, 'no evidence cannot pass review');
  for (const result of ['pass', 'fail']) {
    assert.throws(() => review([...good, { scenario: good[0].scenario, result }]), RangeError,
      `duplicate scenario with result ${result} must throw RangeError`);
    assert.throws(() => review([...good, { scenario: 'invented', result }]), RangeError,
      `unknown scenario with result ${result} must throw RangeError`);
  }
  for (const malformed of [null, {}, 'observations', [null], [[]], [{}],
    [{ scenario: 1, result: 'pass' }], [{ scenario: good[0].scenario, result: 'maybe' }],
    [{ scenario: good[0].scenario }]]) {
    assert.throws(() => review(malformed), TypeError, 'malformed evidence must throw TypeError');
  }
  console.log(`PASS: coverage for ${requiredScenarios.length} scenario IDs and malformed evidence`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
