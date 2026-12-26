import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { measure } from './probe.mjs';
import { ticket } from './domain.mjs';

async function withServer(callback) {
  let requests = 0;
  let active = 0;
  let peak = 0;
  const server = createServer((_req, res) => {
    requests++;
    active++;
    peak = Math.max(peak, active);
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(ticket()));
      active--;
    }, 100);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await callback('http://127.0.0.1:' + server.address().port, () => ({ requests, peak }));
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
}

test('default warm-up can fill all eight client slots, not just four', async () => {
  await withServer(async (url, stats) => {
    const result = await measure(url, { attempts: 8, concurrency: 8 });
    assert.equal(result.workload.warmup, 8);
    assert.equal(stats().requests, 16, 'eight warm-ups and eight measured requests');
    assert.equal(result.succeeded, 8);
    assert.equal(result.failed, 0);
    assert.equal(stats().peak, 8);
  });
});

test('explicit partial warm-up must fail before any HTTP work', async () => {
  await withServer(async (url, stats) => {
    await assert.rejects(measure(url, { attempts: 8, concurrency: 8, warmup: 3 }), /warm-up/i);
    assert.equal(stats().requests, 0);
  });
});

test('zero warm-up is an explicit opt-out; a longer warm-up is preserved', async () => {
  await withServer(async (url, stats) => {
    const noWarmup = await measure(url, { attempts: 2, concurrency: 2, warmup: 0 });
    assert.equal(noWarmup.workload.warmup, 0);
    assert.equal(stats().requests, 2);
    const extended = await measure(url, { attempts: 2, concurrency: 2, warmup: 5 });
    assert.equal(extended.workload.warmup, 5);
    assert.equal(stats().requests, 9);
  });
});
