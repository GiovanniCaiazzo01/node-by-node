import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { CpuPool } from './pool.mjs';
import { createReportServer } from './server.mjs';

if (process.argv.includes('--fixture')) {
  const pool = new CpuPool({ size: 1, maxQueued: 1 });
  const server = createReportServer(pool);
  server.listen(0, '127.0.0.1', () => console.log('READY ' + server.address().port));
  process.once('SIGTERM', async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  });
} else {
  async function sendRaw(port, target) {
    const socket = connect(port, '127.0.0.1');
    socket.setTimeout(3000, () => socket.destroy(new Error('raw HTTP deadline')));
    let response = '';
    socket.on('data', (chunk) => { response += chunk.toString('utf8'); });
    await once(socket, 'connect');
    socket.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);
    await once(socket, 'close');
    return response;
  }

  test('malformed absolute request target returns 400; process and Worker survive', async (t) => {
    const fixture = spawn(process.execPath, [fileURLToPath(import.meta.url), '--fixture'], {
      cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'pipe']
    });
    let childError = '';
    fixture.stderr.on('data', (chunk) => { childError += chunk.toString(); });
    const ready = new Promise((resolve, reject) => {
      let buffer = '';
      fixture.stdout.on('data', (chunk) => {
        buffer += chunk.toString();
        const found = buffer.match(/READY (\d+)/);
        if (found) resolve(Number(found[1]));
      });
      fixture.once('error', reject);
      fixture.once('exit', (code) => reject(new Error(`fixture exited ${code}: ${childError.slice(0, 400)}`)));
    });
    t.after(async () => {
      if (fixture.exitCode === null && fixture.signalCode === null) {
        fixture.kill('SIGTERM');
        await once(fixture, 'exit');
      }
    });
    const port = await Promise.race([
      ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('fixture not ready in 5s')), 5000).unref()),
    ]);
    const reply = await sendRaw(port, 'http://[');
    assert.match(reply, /^HTTP\/1\.1 400 /, 'invalid URL must become HTTP 400');
    assert.match(reply, /"error":"invalid_request_target"/);
    const base = `http://127.0.0.1:${port}`;
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    const report = await fetch(`${base}/reports?limit=100`);
    assert.equal(report.status, 200);
    assert.deepEqual(await report.json(), { limit: 100, count: 25 });
  });
}
