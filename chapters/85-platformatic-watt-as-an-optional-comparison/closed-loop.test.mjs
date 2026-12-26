import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { ticket } from './domain.mjs';
import { measure } from './probe.mjs';

// One slow request should not leave three otherwise free client slots idle.
test('a completed request starts the next attempt before an unrelated slow one finishes', async () => {
  let started = 0;
  let releaseFirst;
  let fifthReleasedFirst = false;
  let active = 0;
  let peak = 0;
  const server = createServer((_request, response) => {
    const id = ++started;
    active++;
    peak = Math.max(peak, active);
    const finish = () => {
      active--;
      if (response.destroyed) return false;
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(ticket()));
      return true;
    };
    if (id === 1) {
      // A correct client refills a free slot while this response is held.
      releaseFirst = finish;
      return;
    }
    if (id === 5) fifthReleasedFirst = releaseFirst();
    finish();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const result = await measure(`http://127.0.0.1:${server.address().port}`, {
      attempts: 8, concurrency: 4, warmup: 0
    });
    assert.equal(fifthReleasedFirst, true,
      'a free client slot must not wait for the slowest member of an earlier batch');
    assert.equal(result.succeeded, 8);
    assert.equal(result.failed, 0);
    assert.equal(started, 8);
    assert.ok(peak <= 4, 'the generator must not exceed the requested concurrency');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('a failed warm-up stops new work and lets in-flight requests settle', async () => {
  let started = 0;
  let finished = 0;
  const server = createServer((_request, response) => {
    const id = ++started;
    setTimeout(() => {
      response.writeHead(id === 1 ? 503 : 200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(ticket()));
      finished++;
    }, id === 1 ? 10 : 90);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await assert.rejects(() => measure(`http://127.0.0.1:${server.address().port}`, {
      attempts: 8, concurrency: 3, warmup: 9
    }), /response mismatch/);
    assert.equal(started, 3, 'no more warm-up work or measured requests should start after failure');
    assert.equal(finished, 3, 'in-flight warm-up requests must settle before rejection');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
