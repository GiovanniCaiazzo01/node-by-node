import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createNativeServer } from './native.mjs';
import { ticket } from './domain.mjs';
import { localTarget, measure } from './probe.mjs';
import { assess } from './solution.mjs';

const run = (...args) => spawnSync(process.execPath, ['check.mjs', ...args], { cwd: import.meta.dirname, encoding: 'utf8' });

test('shared ticket contract is stable', () => assert.deepEqual(ticket(), { id: 101, ownerId: 1, status: 'open' }));
test('probe rejects external or credential-bearing hosts', () => {
  for (const url of ['https://example.com/', 'http://localhost:3041/', 'http://user:pass@127.0.0.1:3041/', 'http://127.0.0.1:3041/x']) {
    assert.throws(() => localTarget(url));
  }
});
test('loopback-only probe must not follow redirects to another destination', async () => {
  let targetHits = 0;
  const target = createServer((request, response) => {
    targetHits++;
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(ticket()));
  });
  const redirector = createServer((request, response) => {
    response.writeHead(302, { location: `http://127.0.0.1:${target.address().port}/tickets/101` });
    response.end();
  });
  target.listen(0, '127.0.0.1');
  await once(target, 'listening');
  redirector.listen(0, '127.0.0.1');
  await once(redirector, 'listening');
  try {
    const origin = `http://127.0.0.1:${redirector.address().port}`;
    const measured = await measure(origin, { attempts: 2, concurrency: 1, warmup: 0 });
    assert.equal(measured.succeeded, 0, 'a redirect must not count as a successful local response');
    assert.equal(measured.failed, 2);
    assert.equal(targetHits, 0, 'the redirect destination must never be contacted');
    await assert.rejects(() => measure(origin, { attempts: 1, concurrency: 1, warmup: 1 }));
    assert.equal(targetHits, 0, 'a warm-up must not follow redirects either');
  } finally {
    redirector.close();
    target.close();
    await Promise.all([once(redirector, 'close'), once(target, 'close')]);
  }
});

test('real HTTP loopback produces successful observations', async () => {
  const server = createNativeServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const out = await measure(`http://127.0.0.1:${server.address().port}`, { attempts: 40, concurrency: 4, warmup: 4 });
    assert.equal(out.failed, 0);
    assert.equal(out.succeeded, 40);
    assert.ok(out.p95Ms >= out.p50Ms);
  } finally { server.close(); await once(server, 'close'); }
});
test('solution does not mistake lower latency for comparability', () => {
  const base = { workload: { method: 'GET', path: '/tickets/101', attempts: 40, concurrency: 4, warmup: 4 }, dataset: 'data', environment: 'host', succeeded: 40, failed: 0, p95Ms: 20 };
  assert.deepEqual(assess(base, { ...base, p95Ms: 50 }), { comparable: true, reason: 'matched' });
  assert.deepEqual(assess(base, { ...base, succeeded: 39, failed: 1, p95Ms: 1 }), { comparable: false, reason: 'errors' });
});
test('checker accepts solution, rejects bad starter and usage', () => {
  const good = run('./solution.mjs'); const bad = run('./starter.mjs'); const usage = run();
  assert.equal(good.status, 0, good.stderr);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /case 1/);
  assert.equal(usage.status, 2);
});

test('a large padded JSON response is a failed probe, not a tiny-ticket success', async () => {
  const padded = ' '.repeat(512 * 1024) + JSON.stringify(ticket());
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(padded);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const result = await measure(origin, { attempts: 2, concurrency: 1, warmup: 0 });
    assert.equal(result.succeeded, 0);
    assert.equal(result.failed, 2);
    assert.equal(result.p95Ms, null);
    await assert.rejects(() => measure(origin, { attempts: 1, concurrency: 1, warmup: 1 }), /response too large/);
  } finally { server.close(); await once(server, 'close'); }
});

test('a valid JSON shape served as plain text is not a matching HTTP contract', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/plain' });
    response.end(JSON.stringify(ticket()));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const result = await measure(origin, { attempts: 1, concurrency: 1, warmup: 0 });
    assert.equal(result.succeeded, 0);
    assert.equal(result.failed, 1);
  } finally { server.close(); await once(server, 'close'); }
});

// JSON objects have no significant member order. Both HTTP adapters may
// serialize the same ticket fields in different orders.
test('the probe compares JSON fields, not their serialization order', async () => {
  let payload = JSON.stringify({ status: 'open', ownerId: 1, id: 101 });
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(payload);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const equivalent = await measure(origin, { attempts: 2, concurrency: 1, warmup: 1 });
    assert.equal(equivalent.succeeded, 2, 'a reordered JSON object is still the same ticket');
    assert.equal(equivalent.failed, 0);

    payload = JSON.stringify({ id: 101, ownerId: 1, status: 'open', privateNote: 'extra' });
    const extraField = await measure(origin, { attempts: 1, concurrency: 1, warmup: 0 });
    assert.equal(extraField.succeeded, 0, 'unexpected fields must still be rejected');
    assert.equal(extraField.failed, 1);

    payload = JSON.stringify({ id: '101', ownerId: 1, status: 'open' });
    const wrongType = await measure(origin, { attempts: 1, concurrency: 1, warmup: 0 });
    assert.equal(wrongType.succeeded, 0, 'wrong value types must still be rejected');
    assert.equal(wrongType.failed, 1);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

// A sequential warm-up prepares one in-flight connection even when the measured
// run uses several. Compare the same concurrent workload in both phases.
test('warm-up drives the requested concurrency without adding to measured results', async () => {
  let requests = 0;
  let activeWarmup = 0;
  let peakWarmup = 0;
  const server = createServer((_request, response) => {
    const isWarmup = ++requests <= 4;
    if (isWarmup) {
      activeWarmup++;
      peakWarmup = Math.max(peakWarmup, activeWarmup);
    }
    setTimeout(() => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(ticket()));
      if (isWarmup) activeWarmup--;
    }, 120);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const result = await measure(`http://127.0.0.1:${server.address().port}`, {
      warmup: 4, attempts: 4, concurrency: 4
    });
    assert.equal(peakWarmup, 4, 'four warm-up requests must overlap');
    assert.equal(requests, 8);
    assert.equal(result.succeeded, 4, 'warm-up successes must not enter the sample');
    assert.equal(result.failed, 0);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('a failing concurrent warm-up settles its in-flight requests without starting measurement', async () => {
  let started = 0;
  let finished = 0;
  const server = createServer((_request, response) => {
    const index = ++started;
    setTimeout(() => {
      response.writeHead(index === 1 ? 503 : 200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(ticket()));
      finished++;
    }, index === 1 ? 10 : 80);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await assert.rejects(() => measure(`http://127.0.0.1:${server.address().port}`, {
      warmup: 3, attempts: 5, concurrency: 3
    }), /response mismatch/);
    assert.equal(started, 3, 'all three warm-up requests should have started');
    assert.equal(finished, 3, 'all in-flight warm-up requests should finish before rejection');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
