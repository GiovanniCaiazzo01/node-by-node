import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { chooseReadyReplica } from './routing.mjs';
import { chooseReadyReplica as broken } from './starter.mjs';
import { chooseReadyReplica as fixed } from './solution.mjs';
import { startReplica, stopReplica } from './lifecycle.mjs';
import { startProxy } from './proxy.mjs';

const backends = [{ id: 'alpha', ready: true }, { id: 'down', ready: false }, { id: 'bravo', ready: true }];

test('round robin visits only ready replicas', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => chooseReadyReplica(backends, i).replica.id), [
    'alpha', 'bravo', 'alpha', 'bravo',
  ]);
});

test('all replicas down returns no selection without consuming a turn', () => {
  assert.deepEqual(chooseReadyReplica([{ id: 'alpha', ready: false }], 4), {
    replica: null, nextCursor: 4,
  });
});

test('bad selection inputs fail clearly', () => {
  assert.throws(() => chooseReadyReplica(null, 0), TypeError);
  assert.throws(() => chooseReadyReplica(backends, -1), TypeError);
  assert.throws(() => chooseReadyReplica([{ id: 'incomplete' }], 0), TypeError);
});

test('selection returns the original replica and rejects a missing array entry', () => {
  assert.equal(chooseReadyReplica(backends, 1).replica, backends[2]);
  assert.throws(() => chooseReadyReplica([backends[0], , backends[2]], 0), TypeError);
});

test('the last safe cursor can be retained but cannot advance', () => {
  const cursor = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(chooseReadyReplica([backends[1]], cursor), { replica: null, nextCursor: cursor });
  assert.throws(() => chooseReadyReplica(backends, cursor), RangeError);
});

test('deliberately broken starter can choose a down replica', () => {
  assert.equal(broken(backends, 1).replica.id, 'down');
  assert.equal(fixed(backends, 1).replica.id, 'bravo');
});

test('proxy refuses a missing replica before listening', async () => {
  const replicas = new Array(2);
  replicas[1] = { id: 'alpha', port: 12345 };
  await assert.rejects(async () => {
    const proxy = await startProxy(replicas);
    await proxy.close();
  }, TypeError);
});

test('real independent processes: distribute GET, stop one, then return 503 when none remain', async () => {
  let alpha;
  let bravo;
  let proxy;
  try {
    alpha = await startReplica('alpha');
    bravo = await startReplica('bravo');
    assert.notEqual(alpha.pid, bravo.pid);
    proxy = await startProxy([alpha, bravo]);
    const get = async (method = 'GET', path = '/tickets') => {
      const result = await fetch(`http://127.0.0.1:${proxy.port}${path}`, {
        method, signal: AbortSignal.timeout(1800),
      });
      return { status: result.status, body: await result.json() };
    };
    const responses = [];
    for (let i = 0; i < 4; i += 1) responses.push(await get());
    assert.deepEqual(responses.map((r) => r.body.replica), [
      'alpha', 'bravo', 'alpha', 'bravo',
    ]);
    assert.deepEqual(responses.map((r) => r.body.localRequests), [1, 1, 2, 2]);
    assert.equal((await get('POST')).status, 405);
    assert.equal((await get('GET', '/missing')).status, 404);
    await stopReplica(alpha);
    for (let i = 0; i < 3; i += 1) {
      const r = await get();
      assert.equal(r.status, 200);
      assert.equal(r.body.replica, 'bravo');
    }
    await stopReplica(bravo);
    const unavailable = await get();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.body.error, 'no ready replicas');
  } finally {
    if (proxy) await proxy.close();
    await Promise.all([stopReplica(alpha), stopReplica(bravo)]);
  }
});

test('an oversized ticket response returns 502 and the proxy can serve another request', async () => {
  const ticket = JSON.stringify({ replica: 'alpha', title: 'é'.repeat(4_000) });
  const atLimit = ticket.padEnd(ticket.length + 8_192 - Buffer.byteLength(ticket), ' ');
  const replies = [atLimit, atLimit + ' ', ticket];
  let ticketReads = 0;
  const backend = createServer((request, response) => {
    response.setHeader('content-type', 'application/json');
    response.end(request.url === '/ready' ? '{"ready":true}' : replies[ticketReads++]);
  });
  backend.listen(0, '127.0.0.1');
  await once(backend, 'listening');
  let proxy;
  try {
    proxy = await startProxy([{ id: 'alpha', port: backend.address().port }]);
    const read = async () => {
      const response = await fetch(`http://127.0.0.1:${proxy.port}/tickets`, { signal: AbortSignal.timeout(2_000) });
      return { status: response.status, body: await response.json() };
    };
    const expected = { status: 200, body: JSON.parse(ticket) };
    assert.deepEqual(await read(), expected);
    assert.deepEqual(await read(), { status: 502, body: { error: 'selected replica failed' } });
    assert.deepEqual(await read(), expected);
    assert.equal(ticketReads, 3, 'a failed upstream response must not trigger another read');
  } finally {
    if (proxy) await proxy.close();
    await new Promise((resolve, reject) => backend.close(error => error ? reject(error) : resolve()));
  }
});
