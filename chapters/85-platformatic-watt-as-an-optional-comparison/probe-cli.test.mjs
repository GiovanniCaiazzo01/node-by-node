import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { ticket } from './domain.mjs';

async function run(args) {
  const child = spawn(process.execPath, ['probe.mjs', ...args], { cwd: import.meta.dirname });
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8').on('data', data => { stdout += data; });
  child.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
  const [exitCode] = await once(child, 'close');
  return { exitCode, stdout, stderr };
}

async function withServer(handler, check) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await check('http://127.0.0.1:' + server.address().port); }
  finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

function respond(response, status) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(ticket()));
}

test('warm-up HTTP 503 is a run failure, not an invalid command', async () => {
  let requests = 0;
  await withServer((_request, response) => { requests++; respond(response, 503); }, async origin => {
    const out = await run([origin, '2', '1']);
    assert.equal(out.exitCode, 1, out.stderr);
    assert.match(out.stderr, /FAIL: response mismatch/);
    assert.equal(out.stdout, '', 'measurement never started');
    assert.equal(requests, 1, 'no further work after failed warm-up');
  });
});

test('healthy HTTP server produces a successful JSON report', async () => {
  await withServer((_request, response) => respond(response, 200), async origin => {
    const out = await run([origin, '2', '1']);
    assert.equal(out.exitCode, 0, out.stderr);
    const result = JSON.parse(out.stdout);
    assert.equal(result.succeeded, 2);
    assert.equal(result.failed, 0);
  });
});

test('bad CLI arguments exit 2 without contacting either listener', async () => {
  let requests = 0;
  await withServer((_request, response) => { requests++; respond(response, 200); }, async origin => {
    for (const args of [[origin, 'abc'], [origin, '0'], [origin, '2', '40'], ['https://example.com/'], []]) {
      const out = await run(args);
      assert.equal(out.exitCode, 2, out.stderr);
      assert.match(out.stderr, /Usage:/);
      assert.equal(out.stdout, '');
    }
    assert.equal(requests, 0);
  });
});

test('HTTP 503 after successful warm-up preserves measured failure counts', async () => {
  let requests = 0;
  await withServer((_request, response) => respond(response, ++requests === 1 ? 200 : 503), async origin => {
    const out = await run([origin, '3', '1']);
    assert.equal(out.exitCode, 1, out.stderr);
    const result = JSON.parse(out.stdout);
    assert.equal(result.succeeded, 0);
    assert.equal(result.failed, 3);
    assert.equal(requests, 4);
  });
});
