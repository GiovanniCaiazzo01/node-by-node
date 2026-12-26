import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuit } from './circuit.mjs';

test('late failure from before an outage cannot reopen a recovered circuit', () => {
  let clock = 0;
  const circuit = createCircuit({ failuresToOpen: 1, cooldownMs: 100, now: () => clock });
  const slowOldRequest = circuit.begin();
  const fastFailure = circuit.begin();
  circuit.finish(fastFailure, false);
  assert.equal(circuit.snapshot().phase, 'open');

  clock = 100;
  const recoveryProbe = circuit.begin();
  assert.deepEqual(recoveryProbe, { probe: true });
  circuit.finish(recoveryProbe, true);
  assert.equal(circuit.snapshot().phase, 'closed');

  circuit.finish(slowOldRequest, false); // This completion belongs to the previous outage.
  assert.equal(circuit.snapshot().phase, 'closed');
  assert.equal(circuit.snapshot().failures, 0);
});

test('late success from the old generation cannot erase new failures', () => {
  let clock = 0;
  const circuit = createCircuit({ failuresToOpen: 2, cooldownMs: 100, now: () => clock });
  const slowOldRequest = circuit.begin();
  circuit.finish(circuit.begin(), false);
  circuit.finish(circuit.begin(), false);
  assert.equal(circuit.snapshot().phase, 'open');

  clock = 100;
  circuit.finish(circuit.begin(), true); // Recovery probe succeeds.
  circuit.finish(circuit.begin(), false); // New failure must remain counted.
  assert.equal(circuit.snapshot().failures, 1);

  circuit.finish(slowOldRequest, true);
  assert.equal(circuit.snapshot().phase, 'closed');
  assert.equal(circuit.snapshot().failures, 1);
});

test('a failure admitted after recovery still trips the new circuit', () => {
  let clock = 0;
  const circuit = createCircuit({ failuresToOpen: 1, cooldownMs: 100, now: () => clock });
  circuit.finish(circuit.begin(), false);
  clock = 100;
  circuit.finish(circuit.begin(), true);
  circuit.finish(circuit.begin(), false);
  assert.equal(circuit.snapshot().phase, 'open');
});

test('one permit cannot be completed twice', () => {
  const circuit = createCircuit({ failuresToOpen: 2 });
  const permit = circuit.begin();
  circuit.finish(permit, false);
  assert.throws(() => circuit.finish(permit, false), /repeated|unexpected/);
  assert.equal(circuit.snapshot().failures, 1);
});

test('editing the returned permit cannot change how its recovery probe completes', () => {
  let clock = 0;
  const circuit = createCircuit({ failuresToOpen: 1, cooldownMs: 100, now: () => clock });
  circuit.finish(circuit.begin(), false);
  clock = 100;
  const permit = circuit.begin();
  assert.equal(permit.probe, true);
  permit.probe = false;
  circuit.finish(permit, true);
  assert.equal(circuit.snapshot().phase, 'closed');
  assert.equal(circuit.snapshot().probeActive, false);
  assert.deepEqual(circuit.begin(), { probe: false });
});
