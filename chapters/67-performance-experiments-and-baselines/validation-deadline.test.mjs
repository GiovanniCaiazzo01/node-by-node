import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { runBatch } from './load.mjs';

async function withTicketServer(run) {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"tickets":[]}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await run(`http://127.0.0.1:${server.address().port}/tickets`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('a slow async validator cannot turn a timed-out attempt into success', async () => {
  await withTicketServer(async url => {
    const result = await runBatch({ url, count: 1, concurrency: 1, timeoutMs: 30,
      validateResponse: async (_response, text) => {
        assert.equal(text, '{"tickets":[]}');
        await new Promise(resolve => setTimeout(resolve, 180));
        return true;
      },
    });
    assert.equal(result.samples[0].ok, false);
    assert.ok(result.samples[0].ms < 160, 'the load runner must not wait for the slow validator');
  });
});

test('an unresolved asynchronous validator cannot stall the batch forever', async () => {
  await withTicketServer(async url => {
    const batch = runBatch({ url, count: 1, concurrency: 1, timeoutMs: 30,
      validateResponse: async () => new Promise(() => {}),
    });
    let watchdog;
    try {
      const result = await Promise.race([
        batch,
        new Promise((_, reject) => {
          watchdog = setTimeout(() => reject(new Error('batch never finished')), 300);
        }),
      ]);
      assert.deepEqual(result.samples.map(sample => sample.ok), [false]);
    } finally {
      clearTimeout(watchdog);
    }
  });
});

test('a quick validated response still counts as success', async () => {
  await withTicketServer(async url => {
    const result = await runBatch({ url, count: 2, concurrency: 1, timeoutMs: 1000,
      validateResponse: async (response, text) => response.status === 200 && text === '{"tickets":[]}',
    });
    assert.deepEqual(result.samples.map(sample => sample.ok), [true, true]);
  });
});
