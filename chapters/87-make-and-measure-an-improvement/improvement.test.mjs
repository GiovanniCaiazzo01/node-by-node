import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runExperiment } from './measure.mjs';
import { reviewImprovement } from './solution.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const check = (...args) => spawnSync(process.execPath, [join(dir, 'check.mjs'), ...args], { cwd: dir, encoding: 'utf8', timeout: 10_000 });

test('independent policy checker accepts the explained solution', () => {
  const result = check('./solution.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS/);
});

test('checker rejects the wrong p95-only starter for missing contract evidence', () => {
  const result = check('./starter.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Expected inconclusive/);
});

test('checker treats invalid arguments and missing files as setup problems', () => {
  const result = check();
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage/);
  const extra = check('./solution.mjs', 'extra');
  assert.equal(extra.status, 2, extra.stderr);
  assert.match(extra.stderr, /Usage:/);
  const missing = check('./example.mjs/missing.mjs');
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /^SETUP:/);
});

test('bounded actual loopback HTTP run preserves normal and failing responses', async () => {
  const evidence = await runExperiment({ delayMs: 5, count: 4, warmup: 2, concurrency: 2, rounds: 1 });
  assert.equal(evidence.contractChecked, true);
  assert.equal(evidence.failureChecked, true);
  assert.equal(evidence.pairs.length, 1);
  for (const report of [evidence.pairs[0].before, evidence.pairs[0].after]) {
    assert.equal(report.attempts, 4);
    assert.equal(report.failures, 0);
    assert.equal(report.downstreamCalls, 8);
    assert.ok(report.peakDownstream >= 1 && report.peakDownstream <= 4);
  }
  const verdict = reviewImprovement(evidence);
  assert.ok(verdict.reasons.includes('insufficient_pairs'));
  assert.ok(verdict.reasons.includes('insufficient_attempts'));
  assert.equal(verdict.decision, 'inconclusive');
});

test('reject oversized load before creating a service', async () => {
  await assert.rejects(runExperiment({ count: 20_000 }), RangeError);
});

test('a missing performance sample cannot be counted as zero milliseconds', () => {
  const r = { settings: { method: 'GET', path: '/tickets/101/view', dependencyDelayMs: 25, count: 24, warmup: 8, concurrency: 4, timeoutMs: 1000 }, attempts: 24, failures: 0, p95Ms: null, requestsPerSecond: 80, peakDownstream: 4 };
  assert.throws(() => reviewImprovement({ contractChecked: true, failureChecked: true, pairs: [{ before: r, after: r }] }), TypeError);
});
