import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

const target = process.argv[2] ?? process.env.CHECK_TARGET ?? './client.js';
const { fetchTicket: fetchFromUpstream, UpstreamError } = await import(new URL(target, import.meta.url));

// Ordinary HTTP checks should allow for a cold fetch client and a busy test host.
// The tests for timeout and cancellation supply their own deadlines.
function fetchTicket(origin, id, options) {
  return fetchFromUpstream(origin, id, { timeoutMs: 3000, ...options });
}

async function withUpstream(handler, run) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}
const ticket = { id: 'T-42', title: 'Café login', status: 'open' };
function reply(res, status = 200, data = ticket, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}
async function expectKind(action, kind, status) {
  await assert.rejects(action, (e) => e instanceof UpstreamError && e.kind === kind &&
    (status === undefined || e.status === status));
}

test('GET sends the intended path and Accept, returns only validated fields', async () => {
  await withUpstream((req, res) => {
    assert.equal(req.url, '/tickets/T-42');
    assert.equal(req.method, 'GET');
    assert.match(req.headers.accept, /application\/json/);
    reply(res);
  }, async (origin) => assert.deepEqual(await fetchTicket(origin, 'T-42'), ticket));
});

test('non-2xx HTTP results reject with a status, without retries', async () => {
  let count = 0;
  await withUpstream((_req, res) => { count++; reply(res, 503, { error: 'busy' }); },
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'http', 503));
  assert.equal(count, 1);
});

test('404 is an HTTP response, not a network failure', async () => {
  await withUpstream((_req, res) => reply(res, 404, { error: 'missing' }),
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'http', 404));
});

test('rejects wrong Content-Type and no-body successes', async () => {
  await withUpstream((_req, res) => reply(res, 200, 'hello', 'text/plain'),
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'invalid_data'));
  await withUpstream((_req, res) => { res.writeHead(204); res.end(); },
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'invalid_data'));
});

test('malformed JSON and invalid UTF-8 are rejected', async () => {
  await withUpstream((_req, res) => reply(res, 200, '{bad'),
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'invalid_data'));
  await withUpstream((_req, res) => reply(res, 200, Buffer.from([0xff])),
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'invalid_data'));
});

test('rejects valid JSON with the wrong ticket, status or shape', async () => {
  for (const value of [{ ...ticket, id: 'T-99' }, { ...ticket, status: 'admin' },
    { ...ticket, extra: true }, [], null]) {
    await withUpstream((_req, res) => reply(res, 200, value),
      async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'invalid_data'));
  }
});

test('accepts a stream fragmented across UTF-8 boundaries', async () => {
  await withUpstream((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    const bytes = Buffer.from(JSON.stringify(ticket));
    const cut = bytes.indexOf(0xc3) + 1;
    res.write(bytes.subarray(0, cut));
    res.end(bytes.subarray(cut));
  }, async (origin) => assert.deepEqual(await fetchTicket(origin, 'T-42'), ticket));
});

test('enforces an exact byte limit and rejects larger streaming bodies', async () => {
  const bytes = Buffer.from(JSON.stringify(ticket));
  await withUpstream((_req, res) => reply(res, 200, bytes),
    async (origin) => assert.deepEqual(await fetchTicket(origin, 'T-42',
      { maxBytes: bytes.length }), ticket));
  await withUpstream((_req, res) => reply(res, 200, bytes),
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42',
      { maxBytes: bytes.length - 1 }), 'too_large'));
});

test('timeout includes waiting for headers', async () => {
  await withUpstream(() => {},
    async (origin) => expectKind(() => fetchTicket(origin, 'T-42', { timeoutMs: 35 }), 'timeout'));
});

test('timeout also interrupts a stalled response body', async () => {
  await withUpstream((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.write('{"id":');
  }, async (origin) => expectKind(() => fetchTicket(origin, 'T-42', { timeoutMs: 40 }), 'timeout'));
});

test('caller cancellation is distinct from timeout', async () => {
  await withUpstream(() => {}, async (origin) => {
    const controller = new AbortController();
    const pending = fetchTicket(origin, 'T-42', { signal: controller.signal, timeoutMs: 2_000 });
    const check = expectKind(() => pending, 'canceled');
    await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort();
    await check;
  });
});

test('redirects are not followed to a different route', async () => {
  let followed = 0;
  await withUpstream((req, res) => {
    if (req.url === '/tickets/T-42') { res.writeHead(302, { Location: '/secret' }); res.end(); }
    else { followed++; reply(res); }
  }, async (origin) => expectKind(() => fetchTicket(origin, 'T-42'), 'network'));
  assert.equal(followed, 0);
});

test('invalid arguments fail before opening a request', async () => {
  let seen = 0;
  await withUpstream((_req, res) => { seen++; reply(res); }, async (origin) => {
    for (const [base, id, opts] of [
      [origin, 'bad', {}], [origin, 'T-0', {}],
      [origin + '/untrusted', 'T-42', {}], ['file:///etc/passwd', 'T-42', {}],
      [origin, 'T-42', { maxBytes: 0 }], [origin, 'T-42', { timeoutMs: 0 }],
      [origin, 'T-42', { timeoutMs: 31_000 }],
      [origin, 'T-42', { signal: {} }],
    ]) await assert.rejects(() => fetchTicket(base, id, opts));
  });
  assert.equal(seen, 0);
});

test('a failed TCP connection becomes a network error', async () => {
  let origin;
  await withUpstream((_req, res) => reply(res), async (url) => { origin = url; });
  await expectKind(() => fetchTicket(origin, 'T-42'), 'network');
});
