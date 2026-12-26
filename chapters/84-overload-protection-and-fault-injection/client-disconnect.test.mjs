import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { startTicketDependency } from './dependency.mjs';
import { startTicketService } from './service.mjs';
import { createCircuit } from './circuit.mjs';

async function until(predicate) {
  for (let i = 0; i < 300; i++) {
    if (predicate()) return;
    await sleep(2);
  }
  throw new Error('condition not observed');
}

test('caller disconnect does not report a failed dependency', async () => {
  const dependency = await startTicketDependency();
  const service = await startTicketService({
    dependencyUrl: dependency.url,
    maxActive: 1, failuresToOpen: 1, timeoutMs: 1000, cooldownMs: 10000,
  });
  try {
    dependency.setMode('hold');
    const controller = new AbortController();
    const request = fetch(service.url + '/tickets/101', { signal: controller.signal });
    await until(() => dependency.snapshot().held === 1);
    controller.abort();
    await assert.rejects(request, { name: 'AbortError' });
    await until(() => service.snapshot().gate.active === 0);
    assert.equal(service.snapshot().circuit.phase, 'closed');
    assert.equal(service.snapshot().circuit.failures, 0);

    dependency.releaseHeld();
    dependency.setMode('ok');
    const next = await fetch(service.url + '/tickets/101');
    assert.equal(next.status, 200);
    assert.deepEqual(await next.json(), { ticketId: 101, status: 'open' });
  } finally {
    dependency.releaseHeld();
    await service.close();
    await dependency.close();
  }
});

test('unobserved recovery probe must not close the circuit', () => {
  let clock = 0;
  const circuit = createCircuit({ failuresToOpen: 1, cooldownMs: 100, now: () => clock });
  circuit.finish(circuit.begin(), false);
  clock = 100;
  const probe = circuit.begin();
  assert.equal(circuit.snapshot().phase, 'half-open');
  circuit.finish(probe, null);
  assert.equal(circuit.snapshot().phase, 'open');
  assert.equal(circuit.snapshot().probeActive, false);
  clock = 199;
  assert.equal(circuit.begin(), null);
  clock = 200;
  const again = circuit.begin();
  assert.deepEqual(again, { probe: true });
  circuit.finish(again, true);
  assert.equal(circuit.snapshot().phase, 'closed');
});
