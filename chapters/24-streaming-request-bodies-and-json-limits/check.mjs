import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { request, createServer } from 'node:http';
import { once } from 'node:events';

const target = process.env.CHECK_TARGET ?? './body.js';
const { readJsonBody, createBodyServer, MAX_BODY_BYTES } = await import(new URL(target, import.meta.url));

function fakeRequest() {
  const stream = new PassThrough();
  stream.complete = true;
  return stream;
}
function call(port, method, path, payload = '', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, agent: false,
      headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(payload);
  });
}
async function withServer(fn) {
  const server = createBodyServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await fn(server.address().port);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('the exported body limit is 256 bytes', () => {
  assert.equal(MAX_BODY_BYTES, 256);
});

test('fragmented UTF-8 bytes form one JSON object', async () => {
  const stream = fakeRequest();
  const task = readJsonBody(stream);
  const bytes = Buffer.from('{"title":"Café"}');
  const split = bytes.indexOf(0xc3);
  stream.write(bytes.subarray(0, split + 1));
  stream.end(bytes.subarray(split + 1));
  assert.deepEqual(await task, { title: 'Café' });
  for (const event of ['data', 'end', 'close', 'error']) assert.equal(stream.listenerCount(event), 0);
});

test('exact byte limit accepted', async () => {
  const stream = fakeRequest();
  const raw = Buffer.from('{"a":"€"}');
  const task = readJsonBody(stream, raw.length);
  stream.end(raw);
  assert.deepEqual(await task, { a: '€' });
});

test('too many bytes reject promptly and pause unread stream', async () => {
  const stream = fakeRequest();
  const task = readJsonBody(stream, 4);
  stream.write(Buffer.from('{"x":"hello"}'));
  await assert.rejects(task, (error) => error.status === 413);
  assert.equal(stream.isPaused(), true);
  for (const event of ['data', 'end', 'close', 'error']) assert.equal(stream.listenerCount(event), 0);
  stream.destroy();
});

test('invalid JSON, empty body and JSON arrays reject', async () => {
  for (const raw of ['{bad', '', '[]', '42', 'null']) {
    const stream = fakeRequest();
    const task = readJsonBody(stream);
    stream.end(Buffer.from(raw));
    await assert.rejects(task, (error) => error.status === 400);
  }
});

test('invalid UTF-8 is not silently replaced', async () => {
  const stream = fakeRequest();
  const task = readJsonBody(stream);
  stream.end(Buffer.from([0x7b, 0x22, 0x78, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d]));
  await assert.rejects(task, (error) => error.status === 400);
});

test('incomplete request close rejects and removes listeners', async () => {
  const stream = fakeRequest();
  stream.complete = false;
  const task = readJsonBody(stream);
  stream.write('{"title":');
  stream.destroy();
  await assert.rejects(task, (error) => error.status === 400);
  for (const event of ['data', 'end', 'close', 'error']) assert.equal(stream.listenerCount(event), 0);
});

test('maxBytes rejects unsafe limits', () => {
  for (const value of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => readJsonBody(fakeRequest(), value), RangeError);
  }
});

test('successful POST responds 201 with correct UTF-8 byte metadata', async () => withServer(async (port) => {
  const response = await call(port, 'POST', '/tickets', '{"title":"Café access"}',
    { 'Content-Type': 'application/json; charset=utf-8' });
  assert.equal(response.status, 201);
  assert.deepEqual(JSON.parse(response.body), { id: 'T-draft', title: 'Café access' });
  assert.equal(response.headers['content-length'], String(Buffer.byteLength(response.body)));
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(response.headers['cache-control'], 'no-store');
}));

test('malformed JSON gives 400 and oversize body gives 413', async () => withServer(async (port) => {
  const headers = { 'Content-Type': 'application/json', Connection: 'keep-alive' };
  const invalid = await call(port, 'POST', '/tickets', '{broken', headers);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.connection, 'close');
  const big = await call(port, 'POST', '/tickets', '{"title":"' + 'a'.repeat(MAX_BODY_BYTES) + '"}', headers);
  assert.equal(big.status, 413);
  assert.equal(big.headers.connection, 'close');
}));

test('input schema and media type rejected with 400 and 415', async () => withServer(async (port) => {
  const headers = { 'Content-Type': 'application/json' };
  for (const raw of ['{}', '{"title":" "}', '{"title":123}', '{"title":"ok","owner":"admin"}']) {
    assert.equal((await call(port, 'POST', '/tickets', raw, headers)).status, 400);
  }
  assert.equal((await call(port, 'POST', '/tickets', '{"title":"ok"}',
    { 'Content-Type': 'text/plain' })).status, 415);
}));

test('legacy GET and HEAD routes still work; creation is a demo only', async () => withServer(async (port) => {
  assert.equal((await call(port, 'GET', '/health')).status, 204);
  assert.deepEqual(JSON.parse((await call(port, 'GET', '/tickets')).body), { ids: ['T-42'] });
  assert.equal((await call(port, 'HEAD', '/tickets/T-42')).body, '');
  assert.equal((await call(port, 'POST', '/tickets?status=open', '{}',
    { 'Content-Type': 'application/json' })).status, 405);
  const put = await call(port, 'PUT', '/tickets');
  assert.equal(put.status, 405);
  assert.equal(put.headers.allow, 'GET, HEAD, POST');
}));

test('a real interrupted HTTP request is reported incomplete', { timeout: 5_000 }, async ({ signal }) => {
  const server = createServer((req) => {
    void readJsonBody(req).then(
      () => server.emit('bodyResult', { status: 200 }),
      error => server.emit('bodyResult', error),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let client;
  try {
    const received = once(server, 'request', { signal });
    const result = once(server, 'bodyResult', { signal });
    void result.catch(() => {});
    client = request({ host: '127.0.0.1', port: server.address().port, path: '/', method: 'POST',
      headers: { 'Transfer-Encoding': 'chunked' }, agent: false });
    client.on('error', () => {});
    client.write('{"title":');
    await received;
    client.destroy();
    const [error] = await result;
    assert.equal(error.status, 400);
  } finally {
    client?.destroy();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
