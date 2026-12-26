import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { runBatch } from '../67-performance-experiments-and-baselines/load.mjs';
import { matchesTicketView, EXPECTED_TICKET_VIEW } from './contract.mjs';

async function withServer(handler, fn) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await fn(`http://127.0.0.1:${server.address().port}/tickets/101/view`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('a wrong ticket with HTTP 200 is a failed measured request', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 999, title: 'WRONG', commentCount: 0 }));
  }, async url => {
    // The generic Chapter 67 runner has only an HTTP-status contract.
    const statusOnly = await runBatch({ url, count: 2, concurrency: 1 });
    assert.deepEqual(statusOnly.samples.map(s => s.ok), [true, true]);

    // Chapter 75 adds a ticket-specific response contract.
    const checked = await runBatch({ url, count: 2, concurrency: 1, validateResponse: matchesTicketView });
    assert.deepEqual(checked.samples.map(s => s.ok), [false, false]);
  });
});

test('equivalent JSON passes; wrong type, extra field, media type and invalid JSON fail', async () => {
  const cases = [
    ['application/json; charset=utf-8', '{"commentCount":3,"title":"Cannot log in","id":101}', true],
    ['application/json', '{"commentCount":"3","title":"Cannot log in","id":101}', false],
    ['application/json', '{"commentCount":3,"title":"Cannot log in","id":101,"secret":1}', false],
    ['text/plain', JSON.stringify(EXPECTED_TICKET_VIEW), false],
    ['application/json', 'not json', false],
  ];
  let index = 0;
  await withServer((_req, res) => {
    const [type, body] = cases[index++];
    res.writeHead(200, { 'content-type': type }).end(body);
  }, async url => {
    const result = await runBatch({
      url, count: cases.length, concurrency: 1, validateResponse: matchesTicketView,
    });
    assert.deepEqual(result.samples.map(s => s.ok), cases.map(c => c[2]));
  });
});

test('the response limit still applies when a validator is requested', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(' '.repeat(128 * 1024) + JSON.stringify(EXPECTED_TICKET_VIEW));
  }, async url => {
    const result = await runBatch({ url, count: 1, concurrency: 1, validateResponse: matchesTicketView });
    assert.equal(result.samples[0].ok, false);
    await assert.rejects(runBatch({ url, count: 1, concurrency: 1, validateResponse: true }), TypeError);
  });
});
