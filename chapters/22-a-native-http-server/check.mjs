import assert from 'node:assert/strict';
import { request, Server } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const target = process.env.CHECK_TARGET ?? './server.js';
const { createTicketServer } = await import(pathToFileURL(resolve(process.cwd(), target)).href);

async function withServer(check) {
  const server = createTicketServer();
  assert.ok(server instanceof Server, 'createTicketServer must return an HTTP server');
  assert.equal(server.listening, false, 'factory must not bind a port');
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.equal(address.address, '127.0.0.1');
    assert.ok(address.port > 0);
    return await check(address.port);
  } finally {
    if (server.listening) {
      await new Promise((ok, fail) => server.close((error) => error ? fail(error) : ok()));
    }
    assert.equal(server.listening, false);
  }
}

function call(port, method, path) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path, agent: false, timeout: 2000 }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > 8192) {
          req.destroy(new Error('unexpectedly large response'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('request timeout')));
    req.on('error', reject);
    req.end();
  });
}

test('factory returns a server that can bind an OS-assigned loopback port and close', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/health');
    assert.equal(response.status, 204);
  });
});

test('GET /tickets/T-42 sends the same JSON representation and status as chapter 21', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/tickets/T-42');
    assert.equal(response.status, 200);
    assert.deepEqual(JSON.parse(response.body), {
      id: 'T-42', title: 'Café access', status: 'open',
    });
    assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(response.headers['cache-control'], 'no-store');
  });
});

test('Content-Length is the UTF-8 byte count of the real GET response', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/tickets/T-42');
    assert.ok(Buffer.byteLength(response.body) > response.body.length);
    assert.equal(Number(response.headers['content-length']), Buffer.byteLength(response.body));
  });
});

test('HEAD has GET metadata and no bytes on the wire', async () => {
  await withServer(async (port) => {
    const getReply = await call(port, 'GET', '/tickets/T-42');
    const headReply = await call(port, 'HEAD', '/tickets/T-42');
    assert.equal(headReply.status, getReply.status);
    for (const name of ['content-type', 'content-length', 'cache-control']) {
      assert.equal(headReply.headers[name], getReply.headers[name], name);
    }
    assert.equal(headReply.body, '');
  });
});

test('GET /health is 204 with no body or representation metadata', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/health');
    assert.equal(response.status, 204);
    assert.equal(response.body, '');
    assert.equal(response.headers['content-type'], undefined);
    assert.equal(response.headers['content-length'], undefined);
    assert.equal(response.headers['cache-control'], 'no-store');
  });
});

test('HEAD /health is bodyless and has no Content-Length', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'HEAD', '/health');
    assert.equal(response.status, 204);
    assert.equal(response.body, '');
    assert.equal(response.headers['content-length'], undefined);
  });
});

test('missing resources return 404 JSON with correct length', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/tickets/missing');
    assert.equal(response.status, 404);
    assert.deepEqual(JSON.parse(response.body), { error: 'not found' });
    assert.equal(Number(response.headers['content-length']), Buffer.byteLength(response.body));
  });
});

test('HEAD on a missing resource returns 404 metadata without a body', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'HEAD', '/missing');
    assert.equal(response.status, 404);
    assert.equal(response.body, '');
    assert.equal(Number(response.headers['content-length']), Buffer.byteLength('{"error":"not found"}'));
  });
});

test('POST on a known path yields 405 and Allow', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'POST', '/tickets/T-42');
    assert.equal(response.status, 405);
    assert.equal(response.headers.allow, 'GET, HEAD');
    assert.deepEqual(JSON.parse(response.body), { error: 'method not allowed' });
  });
});

test('unknown route including a query remains unknown until chapter 23', async () => {
  await withServer(async (port) => {
    const response = await call(port, 'GET', '/tickets/T-42?view=full');
    assert.equal(response.status, 404);
  });
});

test('two requests can be served by one listening server', async () => {
  await withServer(async (port) => {
    const [one, two] = await Promise.all([
      call(port, 'GET', '/health'),
      call(port, 'GET', '/tickets/T-42'),
    ]);
    assert.equal(one.status, 204);
    assert.equal(two.status, 200);
  });
});
