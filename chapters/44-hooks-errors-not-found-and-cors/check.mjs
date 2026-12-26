import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3 || !process.argv[2]?.endsWith('.mjs') ||
    !existsSync(resolve(process.argv[2]))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exit(2);
}

let app;
try {
  const { buildApp } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');
  app = buildApp();

  const health = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { ok: true });
  assert.equal(health.headers['x-chapter'], '44', 'onSend should mark responses');

  const denied = await app.inject({ method: 'GET', url: '/desk/tickets' });
  assert.equal(denied.statusCode, 401, 'private route must reject missing training key');
  assert.deepEqual(denied.json(), { error: 'Training key required' });
  const deniedInvalid = await app.inject({ method: 'GET', url: '/desk/tickets/abc' });
  assert.equal(deniedInvalid.statusCode, 401, 'check the training key before validating parameters');

  const headers = { 'x-training-key': 'lab-only-key' };
  const listed = await app.inject({ method: 'GET', url: '/desk/tickets', headers });
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(listed.json(), { tickets: [{ id: 7, title: 'Example outage' }] });
  const found = await app.inject({ method: 'GET', url: '/desk/tickets/7', headers });
  assert.equal(found.statusCode, 200);
  assert.deepEqual(found.json(), { id: 7, title: 'Example outage' });
  const invalid = await app.inject({ method: 'GET', url: '/desk/tickets/abc', headers });
  assert.equal(invalid.statusCode, 400, 'bad URL parameter must be rejected');
  assert.deepEqual(invalid.json(), { error: 'Invalid request' });
  const absent = await app.inject({ method: 'GET', url: '/desk/tickets/999', headers });
  assert.equal(absent.statusCode, 404);
  assert.deepEqual(absent.json(), { error: 'Ticket not found' });

  const unexpected = await app.inject({ method: 'GET', url: '/desk/crash', headers });
  assert.equal(unexpected.statusCode, 500);
  assert.deepEqual(unexpected.json(), { error: 'Internal Server Error' }, 'do not leak internal diagnostics');
  const unknown = await app.inject({ method: 'GET', url: '/missing' });
  assert.equal(unknown.statusCode, 404);
  assert.deepEqual(unknown.json(), { error: 'Route not found' });

  const permittedOrigin = 'https://desk.example.test';
  const preflight = await app.inject({
    method: 'OPTIONS', url: '/desk/tickets',
    headers: {
      origin: permittedOrigin,
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'x-training-key'
    }
  });
  assert.equal(preflight.statusCode, 204, 'permitted browser preflight');
  assert.equal(preflight.headers['access-control-allow-origin'], permittedOrigin);
  assert.match(String(preflight.headers['access-control-allow-methods']), /GET/);
  const untrusted = await app.inject({
    method: 'GET', url: '/desk/tickets', headers: { ...headers, origin: 'https://other.example.test' }
  });
  assert.equal(untrusted.statusCode, 200, 'CORS does not deny server-side requests');
  assert.notEqual(untrusted.headers['access-control-allow-origin'], '*', 'do not allow every origin');
  assert.notEqual(untrusted.headers['access-control-allow-origin'], 'https://other.example.test', 'do not reflect arbitrary origins');

  console.log('PASS: hook, scoped gate, error responses, not-found, and browser CORS policy');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (app) await app.close();
}
