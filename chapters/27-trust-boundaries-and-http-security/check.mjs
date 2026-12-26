import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { once } from 'node:events';

const target = process.argv[2] ?? process.env.CHECK_TARGET ?? './solution.js';
const { createSecurityServer } = await import(new URL(target, import.meta.url));

async function withServer(run) {
  const server = createSecurityServer();
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    return await run(server.address().port, server);
  } finally {
    server.closeAllConnections(); // Disposable test fixture only.
    await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  }
}

function send(port, method = 'GET', path = '/tickets', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, method, path,
      headers: { Connection: 'close', ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

function raw(port, message) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1');
    const chunks = [];
    socket.setTimeout(1_000, () => socket.destroy(new Error('fixture socket timeout')));
    socket.on('connect', () => socket.end(message));
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.on('error', reject);
    socket.on('close', (hadError) => {
      if (!hadError) resolve(Buffer.concat(chunks).toString('latin1'));
    });
  });
}

test('ordinary GET sends a JSON response with basic defense-in-depth headers', async () => {
  await withServer(async (port) => {
    const r = await send(port);
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(r.body), [{ id: 'T-42', title: 'Café access' }]);
    assert.equal(r.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(Number(r.headers['content-length']), Buffer.byteLength(r.body));
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.match(r.headers['content-security-policy'], /default-src 'none'/);
    assert.equal(r.headers.vary, 'Origin');
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  });
});

test('exactly trusted origin receives explicit browser read permission', async () => {
  await withServer(async (port) => {
    const r = await send(port, 'GET', '/tickets', { Origin: 'https://desk.example' });
    assert.equal(r.status, 200);
    assert.equal(r.headers['access-control-allow-origin'], 'https://desk.example');
    assert.equal(r.headers['access-control-allow-credentials'], undefined);
  });
});

test('untrusted origin still receives public HTTP response but no CORS permission', async () => {
  await withServer(async (port) => {
    const r = await send(port, 'GET', '/tickets', { Origin: 'https://stranger.example' });
    assert.equal(r.status, 200);
    assert.ok(r.body.includes('T-42')); // CORS is not server-side access control.
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  });
});

test('origin match does not accept deceptive prefixes, suffixes or null', async () => {
  await withServer(async (port) => {
    for (const origin of ['https://desk.example.evil.test', 'https://evil.test/desk.example',
      'http://desk.example', 'null']) {
      const r = await send(port, 'GET', '/tickets', { Origin: origin });
      assert.equal(r.status, 200);
      assert.equal(r.headers['access-control-allow-origin'], undefined);
    }
  });
});

test('HEAD has the GET length but no response body', async () => {
  await withServer(async (port) => {
    const get = await send(port, 'GET');
    const head = await send(port, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
    assert.equal(head.headers['content-length'], get.headers['content-length']);
  });
});

test('valid preflight allows GET with one fixed custom header, with no 204 body', async () => {
  await withServer(async (port) => {
    const r = await send(port, 'OPTIONS', '/tickets', {
      Origin: 'https://desk.example',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'x-client-label',
    });
    assert.equal(r.status, 204);
    assert.equal(r.body, '');
    assert.equal(r.headers['content-length'], undefined);
    assert.equal(r.headers['access-control-allow-origin'], 'https://desk.example');
    assert.equal(r.headers['access-control-allow-methods'], 'GET');
    assert.equal(r.headers['access-control-allow-headers'], 'X-Client-Label');
    assert.match(r.headers.vary, /Access-Control-Request-Headers/);
  });
});

test('preflight without custom requested headers can also succeed', async () => {
  await withServer(async (port) => {
    const r = await send(port, 'OPTIONS', '/tickets', {
      Origin: 'https://desk.example', 'Access-Control-Request-Method': 'GET',
    });
    assert.equal(r.status, 204);
  });
});

test('unknown origin preflight is denied without reflected permission', async () => {
  await withServer(async (port) => {
    const r = await send(port, 'OPTIONS', '/tickets', {
      Origin: 'https://stranger.example', 'Access-Control-Request-Method': 'GET',
    });
    assert.equal(r.status, 403);
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    assert.equal(r.headers['cache-control'], 'no-store');
  });
});

test('preflight rejects unsupported method or missing required fields', async () => {
  await withServer(async (port) => {
    for (const headers of [
      { Origin: 'https://desk.example', 'Access-Control-Request-Method': 'POST' },
      { Origin: 'https://desk.example' },
    ]) assert.equal((await send(port, 'OPTIONS', '/tickets', headers)).status, 403);
  });
});

test('preflight rejects requested headers not explicitly allowed', async () => {
  await withServer(async (port) => {
    for (const value of ['authorization', 'x-client-label,authorization', '']) {
      const r = await send(port, 'OPTIONS', '/tickets', {
        Origin: 'https://desk.example', 'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': value,
      });
      assert.equal(r.status, 403);
    }
  });
});

test('duplicate Origin header is rejected rather than guessed or reflected', async () => {
  await withServer(async (port) => {
    const text = await raw(port, 'GET /tickets HTTP/1.1\r\nHost: 127.0.0.1\r\n'
      + 'Origin: https://desk.example\r\nOrigin: https://evil.test\r\n'
      + 'Connection: close\r\n\r\n');
    assert.match(text, /^HTTP\/1\.1 400 /);
    assert.doesNotMatch(text, /Access-Control-Allow-Origin:/i);
  });
});

test('unknown path gets 404 and unsupported verb gets 405 with Allow', async () => {
  await withServer(async (port) => {
    const missing = await send(port, 'GET', '/private');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers['x-content-type-options'], 'nosniff');
    const method = await send(port, 'POST', '/tickets');
    assert.equal(method.status, 405);
    assert.equal(method.headers.allow, 'GET, HEAD, OPTIONS');
  });
});

test('overlarge request headers are rejected by the HTTP parser before the route', async () => {
  await withServer(async (port, server) => {
    assert.equal(server.maxHeaderSize, 1024);
    const text = await raw(port, 'GET /tickets HTTP/1.1\r\nHost: 127.0.0.1\r\n'
      + 'X-Pad: ' + 'a'.repeat(1500) + '\r\nConnection: close\r\n\r\n');
    assert.match(text, /^HTTP\/1\.1 431 /);
  });
});

test('server config has finite header and request budgets', async () => {
  await withServer(async (_port, server) => {
    assert.equal(server.headersTimeout, 10_000);
    assert.equal(server.requestTimeout, 10_000);
  });
});
