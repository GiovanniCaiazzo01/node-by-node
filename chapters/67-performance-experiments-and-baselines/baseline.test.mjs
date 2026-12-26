import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { summarizeMeasured } from './baseline.mjs';
import { summarizeBaseline } from './solution.mjs';
import { runBatch } from './load.mjs';

async function withServer(handler, fn) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await fn(`http://127.0.0.1:${server.address().port}/tickets?status=open`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('nearest-rank p50/p95 sort only successful measured samples', () => {
  const r = summarizeMeasured([
    { ok: true, ms: 40 }, { ok: false, ms: 500 }, { ok: true, ms: 10 },
    { ok: true, ms: 30 }, { ok: true, ms: 20 },
  ], 1000);
  assert.equal(r.p50Ms, 20);
  assert.equal(r.p95Ms, 40);
  assert.equal(r.requestsPerSecond, 5);
  assert.equal(r.errorRate, 0.2);
});

test('exclude warm-up even when it is very slow', () => {
  const r = summarizeBaseline({ warmup: [{ ok: true, ms: 10000 }], measured: [{ ok: true, ms: 3 }], elapsedMs: 100 });
  assert.deepEqual([r.attempts, r.p50Ms, r.requestsPerSecond], [1, 3, 10]);
});

test('all failures report null success latency', () => {
  const r = summarizeMeasured([{ ok: false, ms: 1 }], 500);
  assert.equal(r.p95Ms, null);
  assert.equal(r.failures, 1);
  assert.equal(r.errorRate, 1);
});

test('bad samples and invalid elapsed time are refused', () => {
  assert.throws(() => summarizeMeasured([], 10), RangeError);
  assert.throws(() => summarizeMeasured([{ ok: true, ms: Infinity }], 10), TypeError);
  assert.throws(() => summarizeMeasured([{ ok: true, ms: 3 }], 0), RangeError);
});

test('real local HTTP GET requests are counted after response bodies complete', async () => {
  let active = 0;
  let maxActive = 0;
  await withServer((req, res) => {
    active += 1;
    maxActive = Math.max(active, maxActive);
    setTimeout(() => {
      res.writeHead(200).end('ok');
      active -= 1;
    }, 10);
  }, async (url) => {
    const result = await runBatch({ url, count: 12, concurrency: 3 });
    const report = summarizeMeasured(result.samples, result.elapsedMs);
    assert.equal(report.attempts, 12);
    assert.equal(report.successes, 12);
    assert.ok(maxActive <= 3 && maxActive >= 1);
    assert.ok(report.elapsedMs > 0);
  });
});

test('HTTP 503 is a failed attempt, not a successful latency sample', async () => {
  await withServer((req, res) => res.writeHead(503).end('unavailable'), async (url) => {
    const report = summarizeMeasured((await runBatch({ url, count: 4, concurrency: 2 })).samples, 1000);
    assert.equal(report.failures, 4);
    assert.equal(report.p50Ms, null);
  });
});

test('timed-out requests are failures and all attempts finish', async () => {
  await withServer((req, res) => setTimeout(() => res.writeHead(200).end('late'), 80), async (url) => {
    const result = await runBatch({ url, count: 3, concurrency: 2, timeoutMs: 10 });
    assert.equal(result.samples.filter((x) => !x.ok).length, 3);
  });
});

test('bad concurrency and unbounded counts are rejected before network I/O', async () => {
  const url = 'http://127.0.0.1:1234/tickets?status=open';
  await assert.rejects(runBatch({ url, count: 10001, concurrency: 2 }), RangeError);
  await assert.rejects(runBatch({ url, count: 1, concurrency: 0 }), RangeError);
  await assert.rejects(runBatch({ url: 'https://example.org', count: 1, concurrency: 2 }), TypeError);
  await assert.rejects(runBatch({ url: 'http://127.0.0.1:80@evil.example/', count: 1, concurrency: 2 }), TypeError);
});

// Checking only the first URL does not make a fetch-based load generator local:
// by default, fetch follows a 302 to a different server (or even a remote host).
test('redirects cannot escape the chosen loopback benchmark target', async () => {
  let otherServerHits = 0;
  const otherServer = createServer((_req, res) => {
    otherServerHits++;
    res.writeHead(200).end('wrong service');
  });
  otherServer.listen(0, '127.0.0.1');
  await once(otherServer, 'listening');
  try {
    const redirectedUrl = `http://127.0.0.1:${otherServer.address().port}/unrelated`;
    await withServer((_req, res) => res.writeHead(302, { location: redirectedUrl }).end(), async url => {
      const result = await runBatch({ url, count: 2, concurrency: 1 });
      assert.deepEqual(result.samples.map(sample => sample.ok), [false, false]);
    });
    assert.equal(otherServerHits, 0, 'a benchmark must not request another server');
  } finally {
    otherServer.closeAllConnections();
    await new Promise((resolve, reject) => otherServer.close(error => error ? reject(error) : resolve()));
  }
});

// The endpoint's normal ticket document is tiny. A large success response must
// not be allowed to distort the latency sample or fill client memory.
test('oversized successful HTTP responses count as failures', async () => {
  const oversized = ' '.repeat(1024 * 1024) + '{"tickets":[]}';
  await withServer((_req, res) => res.writeHead(200, { 'content-type': 'application/json' }).end(oversized), async (url) => {
    const run = await runBatch({ url, count: 2, concurrency: 1, timeoutMs: 1500 });
    const report = summarizeMeasured(run.samples, run.elapsedMs);
    assert.equal(report.successes, 0);
    assert.equal(report.failures, 2);
    assert.equal(report.p95Ms, null);
  });
});

test('a small chunked HTTP body still counts only after completion', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.write('{"tickets":');
    setImmediate(() => res.end('[]}'));
  }, async (url) => {
    const run = await runBatch({ url, count: 2, concurrency: 1 });
    assert.deepEqual(run.samples.map(sample => sample.ok), [true, true]);
  });
});
