import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { runPairedTrials, PairedTrialAbort } from './paired.mjs';
import { ticket, health } from './domain.mjs';

function server(failAt = Infinity) {
  let tickets = 0;
  const http = createServer((req, res) => {
    const path = req.url;
    const status = path === '/__contract_missing__' ? 404 : path === '/tickets/101' && ++tickets === failAt ? 503 : 200;
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(path === '/health' ? health() : ticket()));
  });
  return { http, hits: () => tickets };
}
async function listen(s) {
  s.http.listen(0, '127.0.0.1');
  await once(s.http, 'listening');
  return `http://127.0.0.1:${s.http.address().port}`;
}
async function close(...ss) {
  for (const s of ss) s.http.closeAllConnections();
  await Promise.all(ss.map(s => new Promise(resolve => s.http.close(resolve))));
}

test('later warm-up HTTP 503 preserves only the already completed trials', async () => {
  const a = server(), b = server(5);
  try {
    const native = await listen(a), candidate = await listen(b);
    await assert.rejects(runPairedTrials(native, candidate, { pairs: 2, attempts: 2, concurrency: 1, warmup: 1 }), error => {
      assert.ok(error instanceof PairedTrialAbort);
      assert.equal(error.report.status, 'aborted');
      assert.deepEqual(error.report.failure, { pair: 2, label: 'candidate', stage: 'warmup' });
      assert.deepEqual(error.report.trials.map(t => [t.pair, t.label, t.succeeded, t.failed]),
        [[1, 'native', 2, 0], [1, 'candidate', 2, 0]]);
      return true;
    });
    assert.equal(b.hits(), 5, 'no measured requests after failed warm-up');
  } finally { await close(a, b); }
});

test('CLI exits 1 and prints an aborted report without an invented warm-up trial', async () => {
  const a = server(), b = server(5);
  try {
    const native = await listen(a), candidate = await listen(b);
    const child = spawn(process.execPath, ['paired.mjs', native, candidate, '2', '2', '1'], { cwd: import.meta.dirname });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const [exit] = await once(child, 'close');
    assert.equal(exit, 1);
    assert.equal(JSON.parse(stdout).trials.length, 2);
    assert.match(stderr, /Pair 2 \(candidate\) warm-up failed/);
    assert.equal(b.hits(), 5);
  } finally { await close(a, b); }
});

test('a failed FIRST warm-up has no measured report', async () => {
  const a = server(2), b = server();
  try {
    const native = await listen(a), candidate = await listen(b);
    const child = spawn(process.execPath, ['paired.mjs', native, candidate, '2', '2', '1'], { cwd: import.meta.dirname });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const [exit] = await once(child, 'close');
    assert.equal(exit, 1);
    assert.equal(stdout, '');
    assert.match(stderr, /FAIL: response mismatch/);
    assert.equal(a.hits(), 2);
  } finally { await close(a, b); }
});
