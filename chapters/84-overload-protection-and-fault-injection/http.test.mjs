import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { startTicketDependency } from './dependency.mjs';
import { startTicketService } from './service.mjs';

async function get(base, path = '/tickets/101', options) {
  const response = await fetch(base + path, options);
  return { status: response.status, body: await response.json(), headers: response.headers };
}
async function until(predicate) {
  for (let i = 0; i < 300; i++) {
    if (predicate()) return;
    await sleep(2);
  }
  throw new Error('dependency did not receive expected call');
}
async function withServers(fn, options = {}) {
  const dependency = await startTicketDependency();
  const service = await startTicketService({ dependencyUrl: dependency.url, ...options });
  try { await fn(dependency, service); }
  finally {
    dependency.releaseHeld();
    await service.close();
    await dependency.close();
  }
}

test('healthy GET and bounded route/method contract', async () => {
  await withServers(async (dependency, service) => {
    assert.deepEqual((await get(service.url)).body, { ticketId: 101, status: 'open' });
    assert.equal((await get(service.url, '/health')).status, 200);
    assert.equal((await get(service.url, '/other')).status, 404);
    const post = await get(service.url, '/tickets/101', { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET');
    assert.equal(dependency.snapshot().started, 1);
  });
});

test('a held dependency consumes a slot; excess request is HTTP 503 without downstream call', async () => {
  await withServers(async (dependency, service) => {
    dependency.setMode('hold');
    const first = get(service.url);
    await until(() => dependency.snapshot().held === 1);
    const refused = await get(service.url);
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error, 'overloaded');
    assert.equal(refused.headers.get('retry-after'), '1');
    assert.equal(dependency.snapshot().started, 1);
    assert.equal((await get(service.url, '/health')).status, 200);
    dependency.releaseHeld();
    assert.equal((await first).status, 200);
    assert.equal(service.snapshot().gate.active, 0);
  }, { maxActive: 1, timeoutMs: 500 });
});

test('two real HTTP dependency 503s open the circuit and a held single probe closes it', async () => {
  let clock = 0;
  await withServers(async (dependency, service) => {
    dependency.setMode('error');
    assert.equal((await get(service.url)).status, 502);
    assert.equal((await get(service.url)).status, 502);
    const before = dependency.snapshot().started;
    assert.equal((await get(service.url)).body.error, 'circuit_open');
    assert.equal(dependency.snapshot().started, before);
    clock = 199;
    assert.equal((await get(service.url)).status, 503);
    clock = 200;
    dependency.setMode('hold');
    const probe = get(service.url);
    await until(() => dependency.snapshot().held === 1);
    assert.equal(service.snapshot().circuit.phase, 'half-open');
    assert.equal((await get(service.url)).body.error, 'circuit_open');
    assert.equal(dependency.snapshot().started, before + 1);
    dependency.releaseHeld();
    assert.equal((await probe).status, 200);
    assert.equal(service.snapshot().circuit.phase, 'closed');
    dependency.setMode('ok');
    assert.equal((await get(service.url)).status, 200);
  }, { maxActive: 2, cooldownMs: 200, now: () => clock, timeoutMs: 500 });
});

test('a failed half-open probe reopens circuit with a fresh cooldown', async () => {
  let clock = 0;
  await withServers(async (dependency, service) => {
    dependency.setMode('error');
    assert.equal((await get(service.url)).status, 502);
    clock = 200;
    assert.equal((await get(service.url)).status, 502); // failed half-open probe
    assert.equal(service.snapshot().circuit.phase, 'open');
    assert.equal((await get(service.url)).body.error, 'circuit_open');
    clock = 400;
    dependency.setMode('ok');
    assert.equal((await get(service.url)).status, 200);
  }, { cooldownMs: 200, now: () => clock, failuresToOpen: 1 });
});

test('client deadline maps to 504, releases gate, and does not cancel downstream fixture work', async () => {
  await withServers(async (dependency, service) => {
    dependency.setMode('hold');
    const pending = get(service.url);
    await until(() => dependency.snapshot().held === 1);
    const result = await pending;
    assert.deepEqual({ status: result.status, error: result.body.error }, { status: 504, error: 'dependency_timeout' });
    assert.equal(service.snapshot().gate.active, 0);
    assert.equal(service.snapshot().circuit.failures, 1);
    const finished = dependency.snapshot().finished;
    dependency.releaseHeld();
    await until(() => dependency.snapshot().finished === finished + 1);
  }, { maxActive: 1, timeoutMs: 100 });
});

test('malformed successful upstream response counts as a circuit failure', async () => {
  await withServers(async (dependency, service) => {
    dependency.setMode('invalid');
    const bad = await get(service.url);
    assert.equal(bad.status, 502);
    assert.equal(bad.body.error, 'invalid_dependency_reply');
    assert.equal(service.snapshot().circuit.failures, 1);
    assert.equal(service.snapshot().gate.active, 0);
  });
});

test('transport connection failure is 502, not a fabricated timeout', async () => {
  const service = await startTicketService({ dependencyUrl: 'http://127.0.0.1:0/ticket', timeoutMs: 300 });
  try {
    const bad = await get(service.url);
    assert.equal(bad.status, 502);
    assert.equal(bad.body.error, 'dependency_failed');
    assert.equal(service.snapshot().gate.active, 0);
  } finally { await service.close(); }
});
