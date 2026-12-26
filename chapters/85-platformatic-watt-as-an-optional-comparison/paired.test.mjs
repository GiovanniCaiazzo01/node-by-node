import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createNativeServer } from './native.mjs';
import { ticket, health } from './domain.mjs';
import { runPairedTrials } from './paired.mjs';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}
async function close(...servers) {
  for (const server of servers) server.closeAllConnections();
  await Promise.all(servers.map(server => new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()))));
}
function answer(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}
async function runCli(args) {
  const child = spawn(process.execPath, ['paired.mjs', ...args], { cwd: import.meta.dirname });
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8').on('data', x => { stdout += x; });
  child.stderr.setEncoding('utf8').on('data', x => { stderr += x; });
  const [status] = await once(child, 'close');
  return { status, stdout, stderr };
}

test('the real HTTP contract gate precedes alternating A-B, B-A observations', async () => {
  let aHits = 0, bHits = 0;
  const a = createServer((request, response) => {
    aHits++;
    answer(response, request.url === '/__contract_missing__' ? 404 : 200,
      request.url === '/health' ? health() : ticket());
  });
  const b = createServer((request, response) => {
    bHits++;
    answer(response, request.url === '/__contract_missing__' ? 404 : 200,
      request.url === '/health' ? health() : ticket());
  });
  try {
    const aOrigin = await listen(a), bOrigin = await listen(b);
    const out = await runPairedTrials(aOrigin, bOrigin,
      { pairs: 2, attempts: 4, concurrency: 2, warmup: 2 });
    assert.equal(out.contractChecks, 6);
    assert.deepEqual(out.trials.map(x => [x.pair, x.label]),
      [[1, 'native'], [1, 'candidate'], [2, 'candidate'], [2, 'native']]);
    assert.ok(out.trials.every(x => x.failed === 0 && x.succeeded === 4 && x.p95Ms >= x.p50Ms));
    assert.equal(aHits, 3 + 2 * (4 + 2));
    assert.equal(bHits, 3 + 2 * (4 + 2));
  } finally { await close(a, b); }
});

test('a wrong health response fails before any measured ticket traffic', async () => {
  let candidateTicketHits = 0;
  const a = createNativeServer();
  const b = createServer((request, response) => {
    if (request.url === '/tickets/101') candidateTicketHits++;
    answer(response, 200, request.url === '/health' ? { ok: false } : ticket());
  });
  try {
    const ao = await listen(a), bo = await listen(b);
    await assert.rejects(
      runPairedTrials(ao, bo, { pairs: 2, attempts: 4, concurrency: 2 }),
      /candidate \/health: JSON response/
    );
    assert.equal(candidateTicketHits, 0);
  } finally { await close(a, b); }
});

test('a measured 503 stops the remaining pairs rather than reporting a speed winner', async () => {
  const a = createNativeServer();
  let tickets = 0;
  const b = createServer((request, response) => {
    if (request.url === '/health') return answer(response, 200, health());
    if (request.url !== '/tickets/101') return answer(response, 404, { error: 'not_found' });
    tickets++;
    answer(response, tickets === 4 ? 503 : 200, ticket());
  });
  try {
    const ao = await listen(a), bo = await listen(b);
    await assert.rejects(
      runPairedTrials(ao, bo, { pairs: 3, attempts: 4, concurrency: 2, warmup: 2 }),
      /Pair 1 \(candidate\) had 1 failed request/
    );
    assert.equal(tickets, 1 + 2 + 4, 'no second candidate pair is measured');
  } finally { await close(a, b); }
});

test('invalid limits and destinations are rejected before network activity', async () => {
  let hits = 0;
  const a = createServer((_request, response) => { hits++; answer(response, 200, health()); });
  try {
    const origin = await listen(a);
    await assert.rejects(runPairedTrials(origin, origin, { pairs: 1 }), /Invalid paired workload/);
    await assert.rejects(runPairedTrials(origin, origin, { pairs: 2 }), /two distinct/i);
    await assert.rejects(runPairedTrials(origin, 'https://example.com/', { pairs: 2 }), /Expected http/);
    await assert.rejects(runPairedTrials(origin, origin, { pairs: 2, warmup: 1, concurrency: 4 }), /Invalid paired workload/);
    assert.equal(hits, 0);
  } finally { await close(a); }
});

test('CLI prints valid JSON for two live servers and reserves exit 2 for misuse', async () => {
  const a = createNativeServer(), b = createNativeServer();
  try {
    const ao = await listen(a), bo = await listen(b);
    const out = await runCli([ao, bo, '2', '3', '1']);
    assert.equal(out.status, 0, out.stderr);
    const result = JSON.parse(out.stdout);
    assert.equal(result.trials.length, 4);
    assert.ok(result.trials.every(x => x.succeeded === 3));
    const bad = await runCli([ao, bo, 'nonsense']);
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /Usage:/);
    for (const origins of [[ao, 'invalid-url'], [ao, `${bo}/tickets/101`], [ao, ao]]) {
      const invalid = await runCli(origins);
      assert.equal(invalid.status, 2, invalid.stderr);
      assert.match(invalid.stderr, /usage/i);
      assert.equal(invalid.stdout, '');
    }
  } finally { await close(a, b); }
});

test('successful paired report identifies both endpoints and completion', async () => {
  const a = createNativeServer(), b = createNativeServer();
  try {
    const first = await listen(a), second = await listen(b);
    const out = await runPairedTrials(first, second, { pairs: 2, attempts: 3, concurrency: 1, warmup: 1 });
    assert.equal(out.status, 'complete');
    assert.deepEqual(out.origins, { native: first, candidate: second });
    assert.equal(out.trials.length, 4);
  } finally { await close(a, b); }
});

test('measured HTTP failure preserves exact partial evidence instead of a winner', async () => {
  const a = createNativeServer();
  let tickets = 0;
  const b = createServer((request, response) => {
    if (request.url === '/health') return answer(response, 200, health());
    if (request.url !== '/tickets/101') return answer(response, 404, { error: 'not_found' });
    answer(response, ++tickets === 3 ? 503 : 200, ticket());
  });
  try {
    const first = await listen(a), second = await listen(b);
    await assert.rejects(runPairedTrials(first, second, { pairs: 2, attempts: 3, concurrency: 1, warmup: 1 }), error => {
      assert.match(error.message, /Pair 1 \(candidate\) had 1 failed request/);
      assert.equal(error.report?.status, 'aborted');
      assert.deepEqual(error.report?.origins, { native: first, candidate: second });
      assert.deepEqual(error.report?.failure, { pair: 1, label: 'candidate', succeeded: 2, failed: 1 });
      assert.deepEqual(error.report?.trials.map(t => [t.label, t.succeeded, t.failed]), [
        ['native', 3, 0], ['candidate', 2, 1]
      ]);
      return true;
    });
    assert.equal(tickets, 5, 'one contract + one warmup + three measured; no later trial');
  } finally { await close(a, b); }
});

test('measured failure CLI exits 1 and prints aborted JSON for inspection', async () => {
  const a = createNativeServer();
  let tickets = 0;
  const b = createServer((request, response) => {
    if (request.url === '/health') return answer(response, 200, health());
    if (request.url !== '/tickets/101') return answer(response, 404, { error: 'not_found' });
    answer(response, ++tickets === 3 ? 503 : 200, ticket());
  });
  try {
    const first = await listen(a), second = await listen(b);
    const out = await runCli([first, second, '2', '3', '1']);
    assert.equal(out.status, 1);
    assert.match(out.stderr, /FAIL: Pair 1 \(candidate\)/);
    const report = JSON.parse(out.stdout);
    assert.equal(report.status, 'aborted');
    assert.deepEqual(report.failure, { pair: 1, label: 'candidate', succeeded: 2, failed: 1 });
    assert.equal(report.trials.length, 2);
    assert.equal(tickets, 5);
  } finally { await close(a, b); }
});

test('failed contract emits no misleading measured-trial JSON', async () => {
  const a = createNativeServer();
  let ticketHits = 0;
  const b = createServer((request, response) => {
    if (request.url === '/tickets/101') ticketHits++;
    answer(response, 200, request.url === '/health' ? { ok: false } : ticket());
  });
  try {
    const first = await listen(a), second = await listen(b);
    const out = await runCli([first, second, '2', '3', '1']);
    assert.equal(out.status, 1);
    assert.equal(out.stdout, '');
    assert.match(out.stderr, /candidate \/health: JSON response/);
    assert.equal(ticketHits, 0);
  } finally { await close(a, b); }
});
