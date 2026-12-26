import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { CpuPool, OverloadedError } from './pool.mjs';
import { countPrimes } from './prime.mjs';
import { createReportServer } from './server.mjs';

class HeldWorker extends EventEmitter {
  messages = [];
  postMessage(message) { this.messages.push(message); }
  terminate() { return Promise.resolve(0); }
  complete(count = 3) {
    const message = this.messages.shift();
    if (!message) throw new Error('No task to complete');
    this.emit('message', { id: message.id, count });
  }
}

const held = () => new CpuPool({ size: 1, maxQueued: 1, WorkerClass: HeldWorker });

test('real Worker threads calculate primes and reuse a fixed pool', async () => {
  const pool = new CpuPool({ size: 2, maxQueued: 2 });
  try {
    const limits = [50_000, 75_000, 80_000, 100_000];
    const results = await Promise.all(limits.map((n) => pool.submit(n)));
    assert.deepEqual(results, limits.map(countPrimes));
    assert.equal(pool.stats.workers, 2);
    assert.equal(pool.stats.peakActive, 2);
    assert.equal(pool.stats.queued, 0);
  } finally { await pool.close(); }
});

test('admission starts one, queues one and rejects beyond capacity', async () => {
  const pool = held();
  try {
    const one = pool.submit(10);
    const two = pool.submit(11);
    const three = pool.submit(12);
    await assert.rejects(three, OverloadedError);
    assert.equal(pool.stats.active, 1);
    assert.equal(pool.stats.queued, 1);
    assert.equal(pool.stats.rejected, 1);
    assert.equal(pool.stats.peakActive, 1);
    pool.slots[0].worker.complete(4);
    pool.slots[0].worker.complete(5);
    assert.deepEqual(await Promise.all([one, two]), [4, 5]);
    assert.equal(pool.stats.active, 0);
    assert.equal(pool.stats.completed, 2);
    assert.ok(pool.stats.totalQueueWaitMs >= 0);
  } finally { await pool.close(); }
});

test('invalid input is rejected before consuming a slot', async () => {
  const pool = held();
  try {
    await assert.rejects(pool.submit(0), RangeError);
    await assert.rejects(pool.submit(300_001), RangeError);
    await assert.rejects(pool.submit(1.5), RangeError);
    assert.equal(pool.stats.active, 0);
    assert.equal(pool.stats.queued, 0);
  } finally { await pool.close(); }
});

test('Worker error fails active and queued tasks and prevents reuse', async () => {
  const pool = held();
  try {
    const one = pool.submit(20);
    const two = pool.submit(30);
    pool.slots[0].worker.emit('error', new Error('simulated worker fault'));
    await assert.rejects(one, /simulated worker fault/);
    await assert.rejects(two, /simulated worker fault/);
    await assert.rejects(pool.submit(20), /simulated worker fault/);
    assert.equal(pool.stats.active, 0);
    assert.equal(pool.stats.queued, 0);
  } finally { await pool.close(); }
});

test('an unreadable Worker reply fails active and queued work', async () => {
  const pool = held();
  try {
    const results = Promise.allSettled([pool.submit(20), pool.submit(30)]);
    const reason = new Error('simulated unreadable Worker reply');
    pool.slots[0].worker.emit('messageerror', reason);
    assert.equal(pool.stats.active, 0, 'the unreadable reply must release the active slot');
    assert.equal(pool.stats.queued, 0);
    for (const result of await results) {
      assert.equal(result.status, 'rejected');
      assert.equal(result.reason, reason);
    }
    await assert.rejects(pool.submit(20), error => error === reason);
  } finally { await pool.close(); }
});

test('unexpected response cannot be attributed to another request', async () => {
  const pool = held();
  try {
    const result = pool.submit(15);
    pool.slots[0].worker.emit('message', { id: 999, count: 6 });
    await assert.rejects(result, /Invalid Worker reply/);
  } finally { await pool.close(); }
});

test('close rejects unfinished work and new admissions', async () => {
  const pool = held();
  const one = pool.submit(15);
  const two = pool.submit(20);
  await pool.close();
  await assert.rejects(one, /Pool closed/);
  await assert.rejects(two, /Pool closed/);
  await assert.rejects(pool.submit(25), /Pool closed/);
});

test('HTTP loopback returns counts, 400 and 404, and stays responsive to health', async () => {
  const pool = new CpuPool({ size: 2, maxQueued: 2 });
  const server = createReportServer(pool);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const report = await fetch(base + '/reports?limit=100');
    assert.equal(report.status, 200);
    assert.deepEqual(await report.json(), { limit: 100, count: 25 });
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/reports?limit=invalid')).status, 400);
    assert.equal((await fetch(base + '/missing')).status, 404);
    assert.equal((await fetch(base, { method: 'POST' })).status, 405);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.close();
  }
});

test('HTTP overload is bounded, and health still answers while a job waits', async () => {
  const pool = held();
  const server = createReportServer(pool);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const first = fetch(base + '/reports?limit=10');
    const second = fetch(base + '/reports?limit=11');
    // Wait until both requests reach the handler; the held Worker cannot finish yet.
    for (let attempt = 0; pool.stats.queued !== 1 && attempt < 100; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(pool.stats.active, 1);
    assert.equal(pool.stats.queued, 1);
    assert.equal((await fetch(base + '/health')).status, 200);
    const refused = await fetch(base + '/reports?limit=12');
    assert.equal(refused.status, 503);
    assert.equal(refused.headers.get('retry-after'), '1');
    assert.deepEqual(await refused.json(), { error: 'overloaded' });
    pool.slots[0].worker.complete(4);
    pool.slots[0].worker.complete(5);
    assert.deepEqual((await Promise.all([first, second])).map((reply) => reply.status), [200, 200]);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.close();
  }
});

test('checker accepts explained solution and rejects broken starter', () => {
  const run = (name) => spawnSync(process.execPath, ['check.mjs', name], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(run('solution.mjs').status, 0);
  const broken = run('starter.mjs');
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /wanted start, got queue/);
  assert.equal(spawnSync(process.execPath, ['check.mjs'], { cwd: import.meta.dirname }).status, 2);
});
