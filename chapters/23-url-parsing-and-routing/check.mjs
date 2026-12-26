import assert from 'node:assert/strict';
import { request, Server } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const target = process.env.CHECK_TARGET ?? './router.js';
const { planRoute, createRouterServer } = await import(pathToFileURL(resolve(target)).href);

function checkJson(plan, status, object, method = 'GET') {
  assert.equal(plan.status, status);
  assert.equal(plan.headers['Cache-Control'], 'no-store');
  assert.equal(plan.headers['Content-Type'], 'application/json; charset=utf-8');
  const expected = JSON.stringify(object);
  assert.equal(plan.headers['Content-Length'], String(Buffer.byteLength(expected, 'utf8')));
  assert.equal(plan.body, method === 'HEAD' ? '' : expected);
}

async function withServer(check) {
  const server = createRouterServer();
  assert.ok(server instanceof Server);
  assert.equal(server.listening, false);
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    await check(server.address().port);
  } finally {
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  }
}

function call(port, method, path) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method,
      agent: false, timeout: 2000 }, (res) => {
      const chunks = [];
      let bytes = 0;
      res.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 8192) return req.destroy(new Error('oversize response'));
        chunks.push(chunk);
      });
      res.on('end', () => resolve({
        status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('request timed out')));
    req.end();
  });
}

test('list route without filter returns matching IDs', () => {
  checkJson(planRoute({ method: 'GET', target: '/tickets' }), 200, { ids: ['T-42'] });
});

test('URLSearchParams filters the list and does not treat query as path', () => {
  checkJson(planRoute({ method: 'GET', target: '/tickets?status=open' }), 200, { ids: ['T-42'] });
  checkJson(planRoute({ method: 'GET', target: '/tickets?status=resolved' }), 200, { ids: [] });
  checkJson(planRoute({ method: 'GET', target: '/tickets?st%61tus=open' }), 200, { ids: ['T-42'] });
});

test('unknown, duplicate and invalid filters are 400', () => {
  for (const target of ['/tickets?state=open', '/tickets?status=open&status=resolved',
    '/tickets?status=', '/tickets?status=closed', '/tickets?status=%FF']) {
    checkJson(planRoute({ method: 'GET', target }), 400,
      { error: 'invalid request target' });
  }
});

test('one path segment is a ticket identifier; percent encoding is decoded once', () => {
  const plan = planRoute({ method: 'GET', target: '/tickets/T-%34%32' });
  assert.equal(plan.status, 200);
  assert.deepEqual(JSON.parse(plan.body), { id: 'T-42', title: 'Café access', status: 'open' });
  checkJson(planRoute({ method: 'GET', target: '/tickets/T-99' }), 404,
    { error: 'not found' });
});

test('health and ticket details keep the earlier metadata and reject unexpected query fields', () => {
  for (const method of ['GET', 'HEAD']) {
    const health = planRoute({ method, target: '/health' });
    assert.equal(health.status, 204);
    assert.equal(health.body, '');
    assert.equal(health.headers['Cache-Control'], 'no-store');
    const headerNames = Object.keys(health.headers).map(name => name.toLowerCase());
    assert.ok(!headerNames.includes('content-type') && !headerNames.includes('content-length'),
      'health must omit representation metadata');
  }
  assert.equal(planRoute({ method: 'GET', target: '/tickets/T-42' }).status, 200);
  checkJson(planRoute({ method: 'GET', target: '/health?debug=1' }), 400,
    { error: 'invalid request target' });
  checkJson(planRoute({ method: 'GET', target: '/tickets/T-42?view=full' }), 400,
    { error: 'invalid request target' });
});

test('HEAD has GET metadata without a body', () => {
  const get = planRoute({ method: 'GET', target: '/tickets?status=open' });
  const head = planRoute({ method: 'HEAD', target: '/tickets?status=open' });
  assert.equal(head.status, get.status);
  assert.equal(head.body, '');
  assert.deepEqual(head.headers, get.headers);
  checkJson(planRoute({ method: 'HEAD', target: '/missing' }), 404,
    { error: 'not found' }, 'HEAD');
});

test('405 is only for an existing route and provides Allow', () => {
  const plan = planRoute({ method: 'POST', target: '/tickets' });
  checkJson(plan, 405, { error: 'method not allowed' });
  assert.equal(plan.headers.Allow, 'GET, HEAD');
  checkJson(planRoute({ method: 'POST', target: '/missing' }), 404,
    { error: 'not found' });
});

test('malformed percent encodings and encoded separators are not accepted', () => {
  for (const target of ['/tickets/T-%', '/tickets/T-%FF', '/tickets/T-%2F42',
    '/tickets/%2e%2e/health', '/tickets/../health', '//elsewhere/tickets',
    'https://example.invalid/tickets', '/tickets/T-42#fragment']) {
    checkJson(planRoute({ method: 'GET', target }), 400,
      { error: 'invalid request target' });
  }
});

test('wrong request shape is a programmer error', () => {
  for (const request of [{ method: '', target: '/tickets' },
    { method: 'GET', target: '' }, { method: 'GET', target: null }]) {
    assert.throws(() => planRoute(request), TypeError);
  }
});

test('real loopback requests apply query filtering and dynamic IDs', async () => {
  await withServer(async (port) => {
    const found = await call(port, 'GET', '/tickets/T-%34%32');
    assert.equal(found.status, 200);
    assert.equal(JSON.parse(found.body).id, 'T-42');
    const listed = await call(port, 'GET', '/tickets?status=resolved');
    assert.equal(listed.status, 200);
    assert.deepEqual(JSON.parse(listed.body), { ids: [] });
    const unknown = await call(port, 'GET', '/tickets/T-99');
    assert.equal(unknown.status, 404);
  });
});

test('real HTTP HEAD/204 and 405 keep the earlier response contract', async () => {
  await withServer(async (port) => {
    const get = await call(port, 'GET', '/tickets?status=open');
    const head = await call(port, 'HEAD', '/tickets?status=open');
    assert.equal(head.status, get.status);
    assert.equal(head.body, '');
    assert.equal(head.headers['content-length'], get.headers['content-length']);
    const health = await call(port, 'GET', '/health');
    assert.equal(health.status, 204);
    assert.equal(health.headers['content-length'], undefined);
    const blocked = await call(port, 'POST', '/tickets');
    assert.equal(blocked.status, 405);
    assert.equal(blocked.headers.allow, 'GET, HEAD');
  });
});

test('real HTTP invalid filter returns 400 and server still serves later requests', async () => {
  await withServer(async (port) => {
    const invalid = await call(port, 'GET', '/tickets?status=closed');
    assert.equal(invalid.status, 400);
    const good = await call(port, 'GET', '/tickets');
    assert.equal(good.status, 200);
  });
});
