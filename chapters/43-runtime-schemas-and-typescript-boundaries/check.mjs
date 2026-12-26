import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs solution.mjs');
  process.exit(2);
}

let app;
let second;
try {
  const mod = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof mod.buildApp, 'function', 'candidate must export buildApp');
  app = mod.buildApp();
  const good = await app.inject({ method: 'POST', url: '/tickets', payload: { title: 'Email issue' } });
  assert.equal(good.statusCode, 201, 'valid draft should create a ticket');
  assert.equal(good.headers.location, '/tickets/101');
  assert.deepEqual(good.json(), { id: 101, title: 'Email issue', status: 'open' }, 'response must expose only public fields');

  for (const [label, payload] of [
    ['missing title', {}],
    ['title shorter than 3 characters', { title: 'No' }],
    ['numeric title', { title: 23 }],
    ['title longer than 80 characters', { title: 'x'.repeat(81) }],
  ]) {
    const bad = await app.inject({ method: 'POST', url: '/tickets', payload });
    assert.equal(bad.statusCode, 400, `${label} must be rejected`);
  }
  const found = await app.inject({ method: 'GET', url: '/tickets/101' });
  assert.equal(found.statusCode, 200);
  assert.deepEqual(found.json(), { id: 101, title: 'Email issue', status: 'open' });
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/abc' })).statusCode, 400, 'invalid ID must be rejected');
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/999' })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/tickets/102' })).statusCode, 404, 'invalid requests must not create tickets');
  for (const title of ['ABC', 'x'.repeat(80)]) {
    const atLimit = await app.inject({ method: 'POST', url: '/tickets', payload: { title } });
    assert.equal(atLimit.statusCode, 201, 'titles at the 3 and 80 character limits must be accepted');
    assert.equal(atLimit.json().title, title);
  }

  second = mod.buildApp();
  assert.equal((await second.inject({ method: 'GET', url: '/tickets/101' })).statusCode, 404, 'app factories must not share ticket arrays');
  console.log('PASS: request schemas, public serialization and isolated state');
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
} finally {
  if (second) await second.close();
  if (app) await app.close();
}
