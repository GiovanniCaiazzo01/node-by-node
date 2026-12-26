import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUploadApp } from './fastify-route.mjs';
import { MAX_FILE_BYTES } from './solution.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eb8AAAAASUVORK5CYII=', 'base64');
function multipartBody(content, mime = 'image/png', field = 'attachment') {
  const before = Buffer.from(`--testboundary\r\nContent-Disposition: form-data; name="${field}"; filename="unsafe/../../x.png"\r\nContent-Type: ${mime}\r\n\r\n`);
  const after = Buffer.from('\r\n--testboundary--\r\n');
  return Buffer.concat([before, content, after]);
}
async function withApp(run) {
  const app = await buildUploadApp({
    getVerifiedActor: async (req) => req.headers.authorization === 'Bearer test-session' ? { id: 7 } : null,
    mayAttach: async (actor, ticketId) => actor.id === 7 && ticketId === 12,
  });
  try { await run(app); } finally { await app.close(); }
}
function inject(app, buffer, path = '/tickets/12/attachment') {
  return app.inject({ method: 'POST', url: path, headers: { authorization: 'Bearer test-session', 'content-type': 'multipart/form-data; boundary=testboundary' }, payload: buffer });
}
test('streamed multipart PNG reaches policy, never stores filename', () => withApp(async (app) => {
  const response = await inject(app, multipartBody(png));
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(JSON.parse(response.body), { inspected: true, bytes: png.length, width: 1, height: 1 });
}));
test('declared PNG with text body is rejected', () => withApp(async (app) => {
  const response = await inject(app, multipartBody(Buffer.from('this is text')));
  assert.equal(response.statusCode, 400, response.body);
}));
test('wrong declared MIME is rejected after consuming the file stream', () => withApp(async (app) => {
  const response = await inject(app, multipartBody(png, 'text/plain'));
  assert.equal(response.statusCode, 415, response.body);
}));
test('wrong field name is rejected after consuming the file stream', () => withApp(async (app) => {
  const response = await inject(app, multipartBody(png, 'image/png', 'other'));
  assert.equal(response.statusCode, 400, response.body);
}));
test('a file with an accepted header at exactly the byte limit is accepted', () => withApp(async (app) => {
  const atLimit = Buffer.alloc(MAX_FILE_BYTES);
  png.copy(atLimit);
  const response = await inject(app, multipartBody(atLimit));
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().bytes, MAX_FILE_BYTES);
}));
test('over-limit file is rejected with 413', () => withApp(async (app) => {
  const response = await inject(app, multipartBody(Buffer.alloc(MAX_FILE_BYTES + 1)));
  assert.equal(response.statusCode, 413, response.body);
}));
test('must authenticate and authorize before inspecting an attachment', () => withApp(async (app) => {
  const data = multipartBody(png);
  const unauth = await app.inject({ method: 'POST', url: '/tickets/12/attachment', headers: { 'content-type': 'multipart/form-data; boundary=testboundary' }, payload: data });
  assert.equal(unauth.statusCode, 401);
  const denied = await inject(app, data, '/tickets/13/attachment');
  assert.equal(denied.statusCode, 403);
}));
test('ticket IDs require the same decimal spelling as the ticket routes', () => withApp(async (app) => {
  const body = multipartBody(png);
  for (const id of ['012', '12.0', '1.2e1']) {
    const response = await inject(app, body, `/tickets/${id}/attachment`);
    assert.equal(response.statusCode, 400, `ticket ID ${id}: ${response.body}`);
  }
}));
test('ticket ID outside PostgreSQL integer range returns 400, not authorization 403', () => withApp(async (app) => {
  const invalid = await inject(app, multipartBody(png), '/tickets/2147483648/attachment');
  assert.equal(invalid.statusCode, 400, invalid.body);
  const permittedRange = await inject(app, multipartBody(png), '/tickets/2147483647/attachment');
  assert.equal(permittedRange.statusCode, 403, permittedRange.body);
}));
