import test from 'node:test';
import assert from 'node:assert/strict';
import { assertLocalUrl, keysFor, LOCAL_URL, TTL_SECONDS } from './keyspace.mjs';

test('only the dedicated loopback endpoint is accepted', () => {
  assert.equal(assertLocalUrl(), LOCAL_URL);
  for (const url of ['redis://localhost:6379', 'redis://192.0.2.10:6379',
    'redis://127.0.0.1:6379', 'redis://user:secret@127.0.0.1:16379']) {
    assert.throws(() => assertLocalUrl(url), /chapter-only/);
  }
});

test('each run gets isolated, well-scoped key names', () => {
  const a = keysFor();
  const b = keysFor();
  assert.notEqual(a.notice, b.notice);
  assert.equal(new Set(Object.values(a)).size, 4);
  for (const key of Object.values(a)) assert.match(key, /^desk:ch56:[0-9a-f-]{36}:/);
  assert.equal(TTL_SECONDS, 90);
});

test('caller cannot inject another namespace into a run identifier', () => {
  assert.throws(() => keysFor('other-project:*'), /UUID/);
  assert.throws(() => keysFor(''), /UUID/);
});
