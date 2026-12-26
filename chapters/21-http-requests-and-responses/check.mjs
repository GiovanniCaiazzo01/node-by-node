import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { test } from 'node:test';

const target = process.env.CHECK_TARGET ?? './solution.js';
const moduleURL = pathToFileURL(resolve(process.cwd(), target));
const { planTicketReply } = await import(moduleURL.href);
const req = (method, path) => planTicketReply({ method, path });
const type = 'application/json; charset=utf-8';

function jsonReply(reply, expectedStatus, value) {
  assert.equal(reply.status, expectedStatus);
  assert.equal(reply.headers['Content-Type'], type);
  assert.equal(reply.headers['Cache-Control'], 'no-store');
  assert.equal(reply.body, JSON.stringify(value));
  assert.equal(reply.headers['Content-Length'], String(Buffer.byteLength(reply.body, 'utf8')));
  const names = ['Cache-Control', 'Content-Length', 'Content-Type'];
  if (expectedStatus === 405) names.unshift('Allow');
  assert.deepEqual(Object.keys(reply.headers).sort(), names, 'only the documented headers are allowed');
}

test('GET returns the documented ticket as JSON', () => {
  jsonReply(req('GET', '/tickets/T-42'), 200,
    { id: 'T-42', title: 'Café access', status: 'open' });
});

test('Content-Length measures UTF-8 bytes, not UTF-16 code units', () => {
  const reply = req('GET', '/tickets/T-42');
  assert.ok(Buffer.byteLength(reply.body, 'utf8') > reply.body.length);
  assert.equal(Number(reply.headers['Content-Length']), Buffer.byteLength(reply.body));
});

test('HEAD has GET metadata and no body', () => {
  const get = req('GET', '/tickets/T-42');
  const head = req('HEAD', '/tickets/T-42');
  assert.equal(head.status, get.status);
  assert.deepEqual(head.headers, get.headers);
  assert.equal(head.body, '');
});

test('GET /health has no content metadata or body', () => {
  const reply = req('GET', '/health');
  assert.equal(reply.status, 204);
  assert.equal(reply.body, '');
  assert.deepEqual(reply.headers, { 'Cache-Control': 'no-store' });
});

test('HEAD /health is also 204 and bodyless', () => {
  assert.deepEqual(req('HEAD', '/health'), req('GET', '/health'));
});

test('unknown resources return 404 JSON', () => {
  jsonReply(req('GET', '/tickets/absent'), 404, { error: 'not found' });
  jsonReply(req('GET', '/missing'), 404, { error: 'not found' });
});

test('HEAD error has the GET error metadata but no body', () => {
  const get = req('GET', '/missing');
  const head = req('HEAD', '/missing');
  assert.equal(head.status, 404);
  assert.deepEqual(head.headers, get.headers);
  assert.equal(head.body, '');
});

test('known resource with unsupported method yields 405 and Allow', () => {
  for (const path of ['/health', '/tickets/T-42']) {
    const reply = req('POST', path);
    jsonReply(reply, 405, { error: 'method not allowed' });
    assert.equal(reply.headers.Allow, 'GET, HEAD');
  }
});

test('methods are case-sensitive rather than silently normalized', () => {
  const reply = req('get', '/tickets/T-42');
  assert.equal(reply.status, 405);
  assert.equal(reply.headers.Allow, 'GET, HEAD');
});

test('unknown resource with unsupported method is still 404 here', () => {
  jsonReply(req('POST', '/unknown'), 404, { error: 'not found' });
});

test('response planning is deterministic and returns fresh headers', () => {
  const first = req('GET', '/tickets/T-42');
  first.headers['Content-Type'] = 'wrong';
  assert.equal(req('GET', '/tickets/T-42').headers['Content-Type'], type);
});

test('invalid request shape fails early', () => {
  for (const value of [null, undefined, 12, {}, { method: 'GET' },
    { method: '', path: '/health' }, { method: 'GET', path: '' },
    { method: 1, path: '/health' }, { method: 'GET', path: 2 }]) {
    assert.throws(() => planTicketReply(value), TypeError);
  }
});
