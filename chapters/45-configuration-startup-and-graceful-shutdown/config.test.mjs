import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from './config.mjs';

test('local defaults and an explicit ephemeral test port', () => {
  assert.deepEqual(readConfig({}), { host: '127.0.0.1', port: 3000 });
  assert.deepEqual(readConfig({ HOST: '0.0.0.0', PORT: '0' }), { host: '0.0.0.0', port: 0 });
});

test('bad ports fail before a socket is opened', () => {
  for (const PORT of ['', ' 3000', '-1', '65536', '3.5', 'Infinity', '01', '9007199254740993']) {
    assert.throws(() => readConfig({ PORT }), /PORT must/);
  }
});

test('unexpected interface names are rejected', () => {
  assert.throws(() => readConfig({ HOST: 'public.example.test' }), /HOST must/);
});
