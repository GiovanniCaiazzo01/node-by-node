import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { verifyContracts } from './contract.mjs';
import { createNativeServer } from './native.mjs';
import { ticket, health } from './domain.mjs';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}
async function stop(...servers) {
  for (const server of servers) server.closeAllConnections();
  await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));
}
function reply(response, code, value, type = 'application/json') {
  response.writeHead(code, { 'content-type': type });
  response.end(JSON.stringify(value));
}

test('six HTTP checks pass against two independent real native servers', async () => {
  const a = createNativeServer(), b = createNativeServer();
  try {
    const first = await listen(a), second = await listen(b);
    assert.deepEqual(await verifyContracts(first, second), {
      checked: 6, paths: ['/health', '/tickets/101', '/__contract_missing__']
    });
  } finally { await stop(a, b); }
});

test('wrong health JSON, ticket owner and missing-route status all fail', async () => {
  const good = createNativeServer();
  let badCase = 'health';
  const bad = createServer((req, res) => {
    if (req.url === '/health') return reply(res, 200, badCase === 'health' ? { ok: false } : health());
    if (req.url === '/tickets/101') return reply(res, 200, badCase === 'ticket' ? { ...ticket(), ownerId: 99 } : ticket());
    return reply(res, badCase === 'missing' ? 200 : 404, { error: 'not_found' });
  });
  try {
    const first = await listen(good), second = await listen(bad);
    await assert.rejects(verifyContracts(first, second), /candidate \/health: JSON response/);
    badCase = 'ticket';
    await assert.rejects(verifyContracts(first, second), /candidate \/tickets\/101: JSON response/);
    badCase = 'missing';
    await assert.rejects(verifyContracts(first, second), /candidate \/__contract_missing__: expected HTTP 404/);
  } finally { await stop(good, bad); }
});

test('wrong content-type and excessive response bodies fail', async () => {
  const good = createNativeServer();
  let large = false;
  const bad = createServer((req, res) => {
    if (req.url !== '/health') return reply(res, req.url === '/tickets/101' ? 200 : 404, ticket());
    if (!large) return reply(res, 200, health(), 'application/json-trick');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(' '.repeat(9000) + JSON.stringify(health()));
  });
  try {
    const first = await listen(good), second = await listen(bad);
    await assert.rejects(verifyContracts(first, second), /candidate \/health: expected application\/json/);
    large = true;
    await assert.rejects(verifyContracts(first, second), /candidate \/health: response exceeds 8 KiB/);
  } finally { await stop(good, bad); }
});

test('redirects are refused without contacting the target server', async () => {
  let targetHits = 0;
  const good = createNativeServer();
  const target = createServer((_req, res) => { targetHits++; reply(res, 200, health()); });
  const redirect = createServer((_req, res) => {
    res.writeHead(302, { location: 'http://127.0.0.1:' + target.address().port + '/health' });
    res.end();
  });
  try {
    const first = await listen(good);
    await listen(target);
    const second = await listen(redirect);
    await assert.rejects(verifyContracts(first, second), /candidate \/health:/);
    assert.equal(targetHits, 0);
  } finally { await stop(good, target, redirect); }
});

test('invalid or identical destinations are rejected before any network work', async () => {
  let hits = 0;
  const server = createServer((_req, res) => { hits++; reply(res, 200, health()); });
  try {
    const first = await listen(server);
    await assert.rejects(verifyContracts(first, 'https://example.com/'), /Expected http:/);
    await assert.rejects(verifyContracts(first, first), /two distinct/);
    await assert.rejects(verifyContracts(first, 'http://user:pass@127.0.0.1:1234/'), /Expected http:/);
    assert.equal(hits, 0);
  } finally { await stop(server); }
});

test('CLI misuse exits 2', () => {
  const result = spawnSync(process.execPath, ['contract.mjs'], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage:/);
});
