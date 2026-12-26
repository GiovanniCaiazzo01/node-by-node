import test from 'node:test';
import assert from 'node:assert/strict';
import { withServer, send, sendRaw } from './test-helpers.mjs';

const serverModule = process.env.SERVER_TARGET ?? '../27-trust-boundaries-and-http-security/solution.js';
const { createSecurityServer } = await import(new URL(serverModule, import.meta.url));

test('GET replies with the expected JSON and exact UTF-8 length', async () => {
  await withServer(createSecurityServer, async (port) => {
    const r = await send(port);
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(r.body.toString('utf8')),
      [{ id: 'T-42', title: 'Café access' }]);
    assert.equal(r.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(Number(r.headers['content-length']), r.body.length);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
  });
});

test('HEAD returns GET metadata but no response bytes', async () => {
  await withServer(createSecurityServer, async (port) => {
    const get = await send(port);
    const head = await send(port, { method: 'HEAD' });
    assert.equal(head.status, get.status);
    assert.equal(head.headers['content-length'], get.headers['content-length']);
    assert.equal(head.body.length, 0);
  });
});

test('trusted Origin is allowed, but an unrelated Origin cannot opt in', async () => {
  await withServer(createSecurityServer, async (port) => {
    const good = await send(port, { headers: { Origin: 'https://desk.example' } });
    assert.equal(good.headers['access-control-allow-origin'], 'https://desk.example');
    assert.equal(good.headers.vary, 'Origin');
    const wrong = await send(port, { headers: { Origin: 'https://desk.example.evil.test' } });
    assert.equal(wrong.status, 200); // This data is public; CORS does not guard the server.
    assert.equal(wrong.headers['access-control-allow-origin'], undefined);
    assert.equal(wrong.headers.vary, 'Origin');
  });
});

test('valid preflight returns a bodyless 204 with narrow permission', async () => {
  await withServer(createSecurityServer, async (port) => {
    const r = await send(port, { method: 'OPTIONS', headers: {
      Origin: 'https://desk.example',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'x-client-label',
    } });
    assert.equal(r.status, 204);
    assert.equal(r.body.length, 0);
    assert.equal(r.headers['content-length'], undefined);
    assert.equal(r.headers['access-control-allow-methods'], 'GET');
    assert.equal(r.headers['access-control-allow-headers'], 'X-Client-Label');
  });
});

test('unsupported preflight is rejected without browser read permission', async () => {
  await withServer(createSecurityServer, async (port) => {
    const r = await send(port, { method: 'OPTIONS', headers: {
      Origin: 'https://desk.example',
      'Access-Control-Request-Method': 'DELETE',
    } });
    assert.equal(r.status, 403);
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  });
});

test('missing route reports 404 rather than a successful empty result', async () => {
  await withServer(createSecurityServer, async (port) => {
    const r = await send(port, { path: '/private' });
    assert.equal(r.status, 404);
    assert.deepEqual(JSON.parse(r.body.toString('utf8')), { error: 'not found' });
  });
});

test('unsupported method reports 405 with the Allow header', async () => {
  await withServer(createSecurityServer, async (port) => {
    const r = await send(port, { method: 'POST' });
    assert.equal(r.status, 405);
    assert.equal(r.headers.allow, 'GET, HEAD, OPTIONS');
  });
});

test('duplicate Origin is rejected on the wire', async () => {
  await withServer(createSecurityServer, async (port) => {
    const wire = 'GET /tickets HTTP/1.1\r\nHost: 127.0.0.1\r\n'
      + 'Origin: https://desk.example\r\nOrigin: https://evil.test\r\n'
      + 'Connection: close\r\n\r\n';
    const r = await sendRaw(port, wire);
    assert.match(r, /^HTTP\/1\.1 400 /);
    assert.doesNotMatch(r, /Access-Control-Allow-Origin:/i);
  });
});

test('HTTP parser rejects large headers before they reach the handler', async () => {
  await withServer(createSecurityServer, async (port, server) => {
    assert.equal(server.maxHeaderSize, 1024);
    const wire = 'GET /tickets HTTP/1.1\r\nHost: 127.0.0.1\r\n'
      + 'X-Pad: ' + 'a'.repeat(1500) + '\r\nConnection: close\r\n\r\n';
    assert.match(await sendRaw(port, wire), /^HTTP\/1\.1 431 /);
  });
});

test('the fixture closes its server even after a failing callback', async () => {
  let server;
  await assert.rejects(withServer(() => {
    server = createSecurityServer();
    return server;
  }, async (port) => {
    assert.equal((await send(port)).status, 200);
    throw new Error('intentional assertion failure');
  }), /intentional assertion failure/);
  assert.equal(server.listening, false);
});
