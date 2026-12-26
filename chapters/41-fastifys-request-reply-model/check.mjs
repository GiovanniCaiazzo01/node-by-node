import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs <trusted-candidate.mjs>');
  process.exit(2);
}

const candidate = resolve(process.argv[2]);
if (!existsSync(candidate)) {
  console.error('Candidate file not found.');
  process.exit(2);
}

let app;
let other;
try {
  const { buildApp } = await import(pathToFileURL(candidate).href);
  assert.equal(typeof buildApp, 'function', 'export buildApp()');
  app = buildApp();
  assert.equal(typeof app.inject, 'function', 'buildApp must return a Fastify instance');

  const get = url => app.inject({ method: 'GET', url });
  const post = payload => app.inject({ method: 'POST', url: '/tickets', payload });

  const found = await get('/tickets/101');
  assert.equal(found.statusCode, 200);
  assert.match(found.headers['content-type'], /application\/json/i);
  assert.deepEqual(found.json(), { id: 101, title: 'Printer not working' });

  for (const url of ['/tickets/abc', '/tickets/0', '/tickets/9007199254740993']) {
    const response = await get(url);
    assert.equal(response.statusCode, 400, `${url} must be rejected as invalid`);
    assert.deepEqual(response.json(), { error: 'Invalid ticket id' }, 'invalid IDs use the documented error body');
  }
  const missing = await get('/tickets/999');
  assert.equal(missing.statusCode, 404);
  assert.deepEqual(missing.json(), { error: 'Ticket not found' });

  for (const payload of [{}, { title: '  ' }, { title: 42 }, { title: 'x'.repeat(81) }]) {
    const response = await post(payload);
    assert.equal(response.statusCode, 400, `invalid title: ${JSON.stringify(payload).slice(0, 30)}`);
  }

  const created = await post({ title: '  Broken keyboard  ' });
  assert.equal(created.statusCode, 201);
  assert.equal(created.headers.location, '/tickets/102');
  assert.deepEqual(created.json(), { id: 102, title: 'Broken keyboard' });
  const followUp = await get('/tickets/102');
  assert.equal(followUp.statusCode, 200);
  assert.deepEqual(followUp.json(), created.json());

  const longestTitle = 'x'.repeat(80);
  const atLimit = await post({ title: `  ${longestTitle}  ` });
  assert.equal(atLimit.statusCode, 201, 'the length limit applies after trimming');
  assert.deepEqual(atLimit.json(), { id: 103, title: longestTitle });

  const unknownRoute = await get('/does-not-exist');
  assert.equal(unknownRoute.statusCode, 404);

  other = buildApp();
  assert.equal((await other.inject({ method: 'GET', url: '/tickets/102' })).statusCode, 404,
    'each app instance must start with fresh ticket data');
  const createdInOther = await other.inject({ method: 'POST', url: '/tickets', payload: { title: 'Second app ticket' } });
  assert.equal(createdInOther.statusCode, 201);
  assert.deepEqual(createdInOther.json(), { id: 102, title: 'Second app ticket' }, 'each app starts at ID 102');
  console.log('PASS: retrieval, invalid IDs, missing tickets, invalid titles, creation, isolation');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (other && typeof other.close === 'function') await other.close();
  if (app && typeof app.close === 'function') await app.close();
}
