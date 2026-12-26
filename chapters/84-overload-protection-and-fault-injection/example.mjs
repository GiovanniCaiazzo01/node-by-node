import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { startTicketDependency } from './dependency.mjs';
import { startTicketService } from './service.mjs';

async function request(base) {
  const response = await fetch(base + '/tickets/101');
  return { status: response.status, body: await response.json() };
}

async function until(predicate) {
  for (let i = 0; i < 300; i++) {
    if (predicate()) return;
    await sleep(2);
  }
  throw new Error('fixture did not receive the expected call');
}

const dependency = await startTicketDependency();
let clock = 0;
const service = await startTicketService({ dependencyUrl: dependency.url, maxActive: 2, timeoutMs: 120, cooldownMs: 200, now: () => clock });
try {
  const healthy = await request(service.url);
  assert.equal(healthy.status, 200);
  dependency.setMode('error');
  assert.equal((await request(service.url)).status, 502);
  assert.equal((await request(service.url)).status, 502);
  const upstreamCallsBeforeOpen = dependency.snapshot().started;
  const refused = await request(service.url);
  assert.equal(refused.body.error, 'circuit_open');
  assert.equal(dependency.snapshot().started, upstreamCallsBeforeOpen);

  clock = 200;
  dependency.setMode('hold');
  const probe = request(service.url);
  await until(() => dependency.snapshot().held === 1);
  const concurrentProbe = await request(service.url);
  assert.equal(concurrentProbe.body.error, 'circuit_open');
  dependency.releaseHeld();
  assert.equal((await probe).status, 200);
  assert.equal(service.snapshot().circuit.phase, 'closed');

  const first = request(service.url);
  const second = request(service.url);
  await until(() => dependency.snapshot().held === 2);
  const overloaded = await request(service.url);
  assert.equal(overloaded.body.error, 'overloaded');
  dependency.releaseHeld();
  assert.equal((await first).status, 200);
  assert.equal((await second).status, 200);

  const timeoutCall = request(service.url);
  await until(() => dependency.snapshot().held === 1);
  const timedOut = await timeoutCall;
  assert.equal(timedOut.status, 504);
  assert.equal(timedOut.body.error, 'dependency_timeout');
  assert.equal(service.snapshot().gate.active, 0);
  const finishedBeforeRelease = dependency.snapshot().finished;
  dependency.releaseHeld();
  await until(() => dependency.snapshot().finished > finishedBeforeRelease);
  console.log(JSON.stringify({ healthy: healthy.status, upstreamFailures: [502, 502], refused, concurrentProbe, overloaded, timedOut, activeAfterTimeout: service.snapshot().gate.active, downstreamFinishedAfterClientTimeout: true }));
} finally {
  dependency.releaseHeld();
  await service.close();
  await dependency.close();
}
