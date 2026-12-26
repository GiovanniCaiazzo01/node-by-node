import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { selectIdentity, createMemoryCounter, decide } from './limiter.mjs';
import { createRedisCounter, FIXED_WINDOW_LUA } from './redis-counter.mjs';

test('session identity cannot be replaced by a forwarded address', () => {
  assert.equal(selectIdentity({ userId: 7, remoteAddress: '192.0.2.10' }), 'user:7');
  assert.equal(selectIdentity({ remoteAddress: '2001:DB8::1' }), 'ip:2001:db8::1');
  assert.throws(() => selectIdentity({ userId: '7', remoteAddress: '192.0.2.10' }), TypeError);
  assert.throws(() => selectIdentity({ remoteAddress: 'not-an-ip' }), TypeError);
});

test('counts the rejected attempt and resets when the first window expires', async () => {
  let now = 0;
  const counter = createMemoryCounter(() => now);
  const options = { counter, identity: 'user:7', limit: 2, windowSeconds: 10 };
  assert.deepEqual(await decide(options), { status: 200, remaining: 1, retryAfter: null });
  assert.deepEqual(await decide(options), { status: 200, remaining: 0, retryAfter: null });
  now = 9999;
  assert.deepEqual(await decide(options), { status: 429, remaining: 0, retryAfter: 1 });
  now = 10000;
  assert.deepEqual(await decide(options), { status: 200, remaining: 1, retryAfter: null });
});

test('different identities have different counters', async () => {
  const counter = createMemoryCounter(() => 0);
  for (let i = 0; i < 4; i += 1) await decide({ counter, identity: 'ip:192.0.2.10' });
  assert.equal((await decide({ counter, identity: 'ip:192.0.2.11' })).status, 200);
});

test('does not turn a missing or failed shared counter into an allow decision', async () => {
  const counter = { async consume() { throw new Error('Redis unavailable'); } };
  await assert.rejects(decide({ counter, identity: 'user:7' }), /Redis unavailable/);
  await assert.rejects(decide({ counter: { async consume() { return { count: 0, ttl: -1 }; } }, identity: 'user:7' }), /invalid count/);
});

test('the Redis adapter sends one EVAL with a scoped key and expiry', async () => {
  const operations = [];
  const counter = createRedisCounter({ async eval(script, options) {
    operations.push({ script, options });
    return [4, 19];
  } }, 'a'.repeat(32));
  assert.deepEqual(await counter.consume('ip:192.0.2.10', 20), { count: 4, ttl: 19 });
  assert.deepEqual(operations[0].options, {
    keys: [`desk:ch58:${'a'.repeat(32)}:ip:192.0.2.10`], arguments: ['20'],
  });
  assert.equal(operations[0].script, FIXED_WINDOW_LUA);
  // Redis TTL may report zero when less than one second remains.
  const nearExpiry = createRedisCounter({ async eval() { return [5, 0]; } }, 'a'.repeat(32));
  assert.deepEqual(await nearExpiry.consume('user:7', 20), { count: 5, ttl: 1 });
  assert.match(FIXED_WINDOW_LUA, /INCR/);
  assert.match(FIXED_WINDOW_LUA, /EXPIRE/);
  await assert.rejects(counter.consume('anything', 20), TypeError);
  assert.throws(() => createRedisCounter({ eval() {} }, '../other'), TypeError);
});

test('the checker accepts a chapter-local path and distinguishes setup from candidate errors', t => {
  const run = (cwd, ...args) => spawnSync(process.execPath, ['check.mjs', ...args], {
    cwd, encoding: 'utf8', timeout: 5_000,
  });
  const chapter = import.meta.dirname;
  const solution = run(chapter, './solution.mjs');
  assert.equal(solution.status, 0, solution.stderr);

  const directory = mkdtempSync(join(tmpdir(), 'chapter-58-check-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const file of ['check.mjs', 'limiter.mjs']) {
    copyFileSync(join(chapter, file), join(directory, file));
  }
  const missing = run(directory, './answer.mjs');
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /^SETUP:/);

  writeFileSync(join(directory, 'answer.mjs'), `
    export function evaluateRequest() { throw new TypeError('answer failed'); }
  `);
  const broken = run(directory, './answer.mjs');
  assert.equal(broken.status, 1, broken.stderr);
  assert.match(broken.stderr, /^FAIL: answer failed/);
});
