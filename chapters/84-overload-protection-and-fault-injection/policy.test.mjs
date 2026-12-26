import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { createGate } from './gate.mjs';
import { createCircuit, decideAttempt } from './circuit.mjs';

const cwd = dirname(fileURLToPath(import.meta.url));

test('a full gate refuses work and release is idempotent', () => {
  const gate = createGate(2);
  const a = gate.enter(); const b = gate.enter();
  assert.equal(gate.enter(), null);
  assert.deepEqual(gate.snapshot(), { active: 2, peak: 2, maxActive: 2 });
  a(); a(); b();
  assert.equal(gate.snapshot().active, 0);
  assert.equal(typeof gate.enter(), 'function');
});

test('invalid admission capacity is rejected', () => {
  for (const n of [0, -1, 1.5, Infinity]) assert.throws(() => createGate(n), RangeError);
});

test('two consecutive failures open the circuit and block until cooldown', () => {
  let now = 0;
  const c = createCircuit({ failuresToOpen: 2, cooldownMs: 100, now: () => now });
  c.finish(c.begin(), false);
  c.finish(c.begin(), false);
  assert.equal(c.snapshot().phase, 'open');
  assert.equal(c.begin(), null);
  now = 99;
  assert.equal(c.begin(), null);
  now = 100;
  assert.deepEqual(c.begin(), { probe: true });
  assert.equal(c.begin(), null);
});

test('a failed probe reopens circuit and successful probe closes it', () => {
  let now = 0;
  const c = createCircuit({ failuresToOpen: 1, cooldownMs: 100, now: () => now });
  c.finish(c.begin(), false);
  now = 100;
  c.finish(c.begin(), false);
  assert.equal(c.snapshot().phase, 'open');
  assert.equal(c.begin(), null);
  now = 200;
  c.finish(c.begin(), true);
  assert.equal(c.snapshot().phase, 'closed');
  assert.equal(c.snapshot().failures, 0);
});

test('success resets the consecutive failure counter', () => {
  const c = createCircuit({ failuresToOpen: 2 });
  c.finish(c.begin(), false);
  c.finish(c.begin(), true);
  c.finish(c.begin(), false);
  assert.equal(c.snapshot().phase, 'closed');
});

test('policy boundary admits only one probe, invalid snapshots throw', () => {
  const base = { phase: 'open', now: 99, openedAt: 0, cooldownMs: 100, probeActive: false };
  assert.deepEqual(decideAttempt(base), { allow: false, probe: false });
  assert.deepEqual(decideAttempt({ ...base, now: 100 }), { allow: true, probe: true });
  assert.deepEqual(decideAttempt({ ...base, now: 100, probeActive: true }), { allow: false, probe: false });
  assert.throws(() => decideAttempt({ ...base, phase: 'invalid' }), TypeError);
});

test('candidate checker accepts solution and rejects broken starter', () => {
  const command = (candidate) => spawnSync(process.execPath, ['check.mjs', candidate], { cwd, encoding: 'utf8' });
  assert.equal(command('./solution.mjs').status, 0);
  const bad = command('./starter.mjs');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /already-reserved probe/);
  assert.equal(spawnSync(process.execPath, ['check.mjs'], { cwd }).status, 2);
});
