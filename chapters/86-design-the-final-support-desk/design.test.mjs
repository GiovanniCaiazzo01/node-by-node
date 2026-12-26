import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { eventBudget, journeys, requiredScenarios } from './blueprint.mjs';
import { reviewCoverage } from './solution.mjs';

const run = (...args) => spawnSync(process.execPath, args, { cwd: import.meta.dirname, encoding: 'utf8', timeout: 8_000 });
const fullEvidence = () => requiredScenarios.map(scenario => ({ scenario, result: 'pass' }));

test('the blueprint names six distinct user/failure journeys and twelve distinct checks', () => {
  assert.equal(journeys.length, 6);
  assert.equal(new Set(journeys.map(item => item.id)).size, 6);
  assert.equal(new Set(requiredScenarios).size, 12);
  for (const item of journeys) {
    assert.ok(item.path.includes('->'));
    assert.ok(item.risk.length > 20);
  }
});

test('the illustrative budget counts too-slow or failed events as bad when specified', () => {
  assert.deepEqual(eventBudget({ eligible: 10_000, target: 0.99, observedBad: 101 }), { allowedBad: 100, remaining: -1 });
  assert.deepEqual(eventBudget({ eligible: 2, target: 0.95, observedBad: 1 }), { allowedBad: 0, remaining: -1 });
  assert.throws(() => eventBudget({ eligible: 0, target: 0.99, observedBad: 0 }), RangeError);
});

test('the self-contained illustration runs and labels its limits', () => {
  const runResult = run('example.mjs');
  assert.equal(runResult.status, 0, runResult.stderr);
  assert.match(runResult.stdout, /budget exceeded by 1/);
  assert.match(runResult.stdout, /does not execute an API/);
});

test('all scenarios must be observed and passed, including negative cases', () => {
  assert.deepEqual(reviewCoverage(fullEvidence()), { ready: true, incomplete: [] });
  const missing = fullEvidence().filter(item => item.scenario !== 'stale-status-409');
  assert.deepEqual(reviewCoverage(missing), { ready: false, incomplete: ['stale-status-409'] });
});

test('failed scenarios are incomplete and malformed reports are rejected', () => {
  const failed = fullEvidence().map(item => item.scenario === 'other-owner-404' ? { ...item, result: 'fail' } : item);
  assert.deepEqual(reviewCoverage(failed), { ready: false, incomplete: ['other-owner-404'] });
  assert.throws(() => reviewCoverage([...fullEvidence(), fullEvidence()[0]]), RangeError);
  assert.throws(() => reviewCoverage([{ scenario: 'fake', result: 'pass' }]), RangeError);
});

test('independent checker accepts the explained solution', () => {
  const result = run('check.mjs', './solution.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS: coverage for 12 scenario IDs/);
});

test('independent checker detects the intentionally unsafe happy-path-only starter', () => {
  const result = run('check.mjs', './starter.mjs');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /missing cross-owner negative test/);
});

test('checker distinguishes invalid arguments and missing files from a failed risk case', () => {
  const result = run('check.mjs');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage:/);
  const extra = run('check.mjs', './solution.mjs', 'extra');
  assert.equal(extra.status, 2, extra.stderr);
  assert.match(extra.stderr, /Usage:/);
  const missing = run('check.mjs', './example.mjs/missing.mjs');
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /^SETUP:/);
});
