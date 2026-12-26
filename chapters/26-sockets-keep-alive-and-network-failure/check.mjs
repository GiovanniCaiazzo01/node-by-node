import test from 'node:test';
import assert from 'node:assert/strict';
import { Agent, createServer } from 'node:http';
import { once } from 'node:events';

const target = process.argv[2] ?? process.env.CHECK_TARGET ?? './client.js';
const { probeTicket, ProbeError } = await import(new URL(target, import.meta.url));

async function withServer(handler, run) {
  const server = createServer(handler);
  let connections = 0;
  server.on('connection', () => { connections++; });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await run(server.address().port, () => connections);
  } finally {
    // Tests may deliberately leave a response stalled. Forceful teardown is
    // limited to this disposable loopback fixture, not a graceful production stop.
    const closing = new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
    server.closeAllConnections();
    await closing;
  }
}
function firstResponseChunk(agent) {
  const chunk = Promise.withResolvers();
  const addRequest = agent.addRequest.bind(agent);
  agent.addRequest = (req, options) => {
    req.once('response', res => res.once('data', chunk.resolve));
    addRequest(req, options);
  };
  return chunk.promise;
}
async function withAgent(run, keepAlive = true) {
  const agent = new Agent({ keepAlive, maxSockets: 1, maxFreeSockets: 1 });
  try { return await run(agent); }
  finally { agent.destroy(); }
}
const makeOptions = (agent, extra = {}) => ({ agent, timeoutMs: 500, ...extra });
const send = (res, body = 'Ticket T-42: Café access', status = 200, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body), ...headers });
  res.end(body);
};
async function fails(fn, kind, status) {
  await assert.rejects(fn, (e) => e instanceof ProbeError && e.kind === kind &&
    (status === undefined || e.status === status));
}

test('two serial requests reuse one TCP socket through a keep-alive agent', async () => {
  await withServer((_req, res) => send(res), async (port, connections) => withAgent(async (agent) => {
    const a = await probeTicket(port, makeOptions(agent));
    const b = await probeTicket(port, makeOptions(agent));
    assert.deepEqual(a, { status: 200, body: 'Ticket T-42: Café access', reusedSocket: false });
    assert.deepEqual(b, { ...a, reusedSocket: true });
    assert.equal(connections(), 1);
  }));
});

test('without idle keep-alive, serial requests open separate connections', async () => {
  await withServer((_req, res) => send(res), async (port, connections) => withAgent(async (agent) => {
    assert.equal((await probeTicket(port, makeOptions(agent))).reusedSocket, false);
    assert.equal((await probeTicket(port, makeOptions(agent))).reusedSocket, false);
    assert.equal(connections(), 2);
  }, false));
});

test('Connection: close prevents socket reuse despite keep-alive', async () => {
  let count = 0;
  await withServer((_req, res) => {
    count++;
    send(res, 'ok', 200, count === 1 ? { Connection: 'close' } : {});
  }, async (port, connections) => withAgent(async (agent) => {
    assert.equal((await probeTicket(port, makeOptions(agent))).reusedSocket, false);
    assert.equal((await probeTicket(port, makeOptions(agent))).reusedSocket, false);
    assert.equal(connections(), 2);
  }));
});

test('a response status like 503 is an HTTP failure, not a TCP failure', async () => {
  let attempts = 0;
  await withServer((_req, res) => { attempts++; send(res, 'unavailable', 503); },
    async (port) => withAgent(async (agent) => fails(
      () => probeTicket(port, makeOptions(agent)), 'http', 503)));
  assert.equal(attempts, 1);
});

test('socket destroyed before headers gives a network error', async () => {
  await withServer((req) => req.socket.destroy(), async (port) => withAgent(async (agent) =>
    fails(() => probeTicket(port, makeOptions(agent)), 'network')));
});

test('connection dropped mid-body is incomplete, not successful', async () => {
  let socket;
  await withServer((_req, res) => {
    socket = res.socket;
    res.writeHead(200, { 'Content-Length': 100 });
    res.write('partial');
  }, async (port) => withAgent(async (agent) => {
    const chunk = firstResponseChunk(agent);
    const pending = probeTicket(port, makeOptions(agent));
    assert.deepEqual(await Promise.race([chunk, pending]), Buffer.from('partial'));
    socket.destroy();
    await fails(() => pending, 'incomplete');
  }));
});

test('deadline also covers a request waiting for the only socket', async () => {
  const accepted = Promise.withResolvers();
  let requests = 0;
  let firstResponse;
  await withServer((_req, res) => {
    requests++;
    if (requests === 1) {
      firstResponse = res;
      accepted.resolve();
    } else send(res, 'ok');
  }, async port => withAgent(async agent => {
    const occupying = probeTicket(port, makeOptions(agent, { timeoutMs: 3000 }));
    void occupying.catch(() => {});
    await Promise.race([accepted.promise, occupying]);
    await fails(() => probeTicket(port, makeOptions(agent, { timeoutMs: 35 })), 'timeout');
    assert.equal(requests, 1);
    send(firstResponse, 'released');
    assert.equal((await occupying).body, 'released');
    assert.equal((await probeTicket(port, makeOptions(agent))).body, 'ok');
    assert.equal(requests, 2, 'the cancelled queued request never reached the server');
  }));
});

test('deadline includes waiting for response headers', async () => {
  await withServer(() => {}, async (port) => withAgent(async (agent) => fails(
    () => probeTicket(port, makeOptions(agent, { timeoutMs: 35 })), 'timeout')));
});

test('deadline also covers a stalled response body', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'Content-Length': 100 }); res.write('partial');
  }, async (port) => withAgent(async (agent) => fails(
    () => probeTicket(port, makeOptions(agent, { timeoutMs: 35 })), 'timeout')));
});

test('byte cap is exact, and overflow cancels rather than buffering', async () => {
  const body = 'Café';
  await withServer((_req, res) => send(res, body), async (port) => withAgent(async (agent) => {
    assert.equal((await probeTicket(port, makeOptions(agent, { maxBytes: 5 }))).body, body);
    await fails(() => probeTicket(port, makeOptions(agent, { maxBytes: 4 })), 'too_large');
  }));
});

test('a multi-byte UTF-8 character may be split between response chunks', async () => {
  const bytes = Buffer.from('Café');
  let response;
  await withServer((_req, res) => {
    response = res;
    res.writeHead(200, { 'Content-Length': bytes.length });
    res.write(bytes.subarray(0, 4));
  }, async (port) => withAgent(async (agent) => {
    const chunk = firstResponseChunk(agent);
    const pending = probeTicket(port, makeOptions(agent));
    assert.deepEqual(await Promise.race([chunk, pending]), bytes.subarray(0, 4));
    response.end(bytes.subarray(4));
    assert.equal((await pending).body, 'Café');
  }));
});

test('invalid UTF-8 is not silently repaired', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'Content-Length': 1 }); res.end(Buffer.from([0xff]));
  }, async (port) => withAgent(async (agent) => fails(
    () => probeTicket(port, makeOptions(agent)), 'invalid_data')));
});

test('bad options fail before any network connection is made', async () => {
  await withServer((_req, res) => send(res), async (port, connections) => withAgent(async (agent) => {
    for (const [p, options] of [
      [0, makeOptions(agent)], [65536, makeOptions(agent)], [3.5, makeOptions(agent)],
      [port, {}], [port, null], [port, makeOptions(agent, { timeoutMs: 0 })],
      [port, makeOptions(agent, { timeoutMs: 30001 })],
      [port, makeOptions(agent, { maxBytes: 0 })],
      [port, makeOptions(agent, { maxBytes: 8193 })],
      [port, makeOptions(agent, { agent: {} })],
    ]) assert.throws(() => probeTicket(p, options));
    assert.equal(connections(), 0);
  }));
});

test('connection refusal is a network error and does not hang', async () => {
  let closedPort;
  await withServer((_req, res) => send(res), async (port) => { closedPort = port; });
  await withAgent(async (agent) => fails(() => probeTicket(closedPort,
    makeOptions(agent, { timeoutMs: 500 })), 'network'));
});
