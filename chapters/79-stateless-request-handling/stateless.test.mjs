import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveTicket } from './identity.mjs';
import { resolveTicket as solution } from './solution.mjs';
import { resolveTicket as starter } from './starter.mjs';
import { startChild, seedSession, stopChild } from './lifecycle.mjs';

const token = () => randomBytes(24).toString('base64url');
const ticket = { id: 't-101', ownerId: 'u-1', title: 'Reset password', status: 'open' };
const deps = (userId = 'u-1') => ({ readSession: async () => ({ userId }), readTicket: async () => ticket });

test('the standalone example runs from a directory with a space and a hash', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'node-by-node ch79 #'));
  try {
    for (const file of ['example.mjs', 'lifecycle.mjs', 'store.mjs', 'replica.mjs', 'identity.mjs']) {
      await copyFile(new URL(file, import.meta.url), join(dir, file));
    }
    const result = spawnSync(process.execPath, ['example.mjs'], { cwd: dir, encoding: 'utf8', timeout: 12_000 });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Owner after replica restart: 200; replacement PID: true/);
    assert.match(result.stdout, /Session dependency stopped: 503/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('missing or malformed credentials do not consult session storage', async () => {
  let calls = 0;
  const methods = { readSession: async () => { calls++; return { userId: 'u-1' }; }, readTicket: async () => ticket };
  assert.equal((await resolveTicket({ authorization: null, ticketId: 't-101' }, methods)).status, 401);
  assert.equal((await resolveTicket({ authorization: 'Bearer short', ticketId: 't-101' }, methods)).status, 401);
  assert.equal(calls, 0);
});

test('current session determines ownership for each request', async () => {
  const a = token();
  assert.equal((await resolveTicket({ authorization: `Bearer ${a}`, ticketId: 't-101' }, deps())).status, 200);
  assert.equal((await resolveTicket({ authorization: `Bearer ${a}`, ticketId: 't-101' }, deps('u-2'))).status, 404);
});

test('unknown token fails closed; session outage returns 503 rather than cached identity', async () => {
  const a = token();
  const request = { authorization: `Bearer ${a}`, ticketId: 't-101' };
  assert.equal((await resolveTicket(request, { ...deps(), readSession: async () => null })).status, 401);
  assert.equal((await resolveTicket(request, { ...deps(), readSession: async () => { throw new Error('offline'); } })).status, 503);
});

test('ticket dependency failures return 503 and do not expose internal messages', async () => {
  const result = await resolveTicket({ authorization: `Bearer ${token()}`, ticketId: 't-101' }, {
    readSession: async () => ({ userId: 'u-1' }),
    readTicket: async () => { throw new Error('internal db password'); },
  });
  assert.deepEqual(result, { status: 503, body: { error: 'ticket service unavailable' } });
});

test('explained solution agrees with implementation', async () => {
  const request = { authorization: `Bearer ${token()}`, ticketId: 't-101' };
  assert.deepEqual(await solution(request, deps()), await resolveTicket(request, deps()));
});

test('deliberately unsafe starter reuses the prior identity on a revoked session', async () => {
  const first = { authorization: `Bearer ${token()}`, ticketId: 't-101' };
  await starter(first, deps());
  const revoked = { authorization: `Bearer ${token()}`, ticketId: 't-101' };
  const result = await starter(revoked, { ...deps(), readSession: async () => null });
  assert.equal(result.status, 200); // This incorrect success is why the checker must reject the starter.
  assert.equal((await resolveTicket(revoked, { ...deps(), readSession: async () => null })).status, 401);
});

test('real independent replicas share session lookup and reject requests on store failure', async () => {
  let store, alpha, bravo;
  const owner = token();
  const outsider = token();
  try {
    store = await startChild('store.mjs');
    await seedSession(store, owner, 'u-1');
    await seedSession(store, outsider, 'u-2');
    alpha = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'alpha' });
    bravo = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'bravo' });
    const get = async (replica, credential = owner, path = '/tickets/t-101', method = 'GET') => {
      const result = await fetch(`http://127.0.0.1:${replica.port}${path}`, {
        method, headers: credential ? { authorization: `Bearer ${credential}` } : {},
        signal: AbortSignal.timeout(1800),
      });
      return { status: result.status, body: await result.json() };
    };
    const a = await get(alpha), b = await get(bravo);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.notEqual(a.body.pid, b.body.pid);
    assert.deepEqual(a.body.ticket, b.body.ticket);
    assert.equal((await get(bravo, outsider)).status, 404);
    assert.equal((await get(alpha, outsider, '/tickets/t-202')).status, 200);
    assert.equal((await get(bravo, null)).status, 401);
    assert.equal((await get(alpha, owner, '/tickets/t-101', 'POST')).status, 405);
    await stopChild(alpha);
    alpha = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'alpha-new' });
    const restarted = await get(alpha);
    assert.equal(restarted.status, 200);
    assert.notEqual(restarted.body.pid, a.body.pid);
    await stopChild(store);
    assert.equal((await get(alpha)).status, 503);
    assert.equal((await get(bravo)).status, 503);
  } finally {
    await Promise.all([stopChild(alpha), stopChild(bravo), stopChild(store)]);
  }
});
