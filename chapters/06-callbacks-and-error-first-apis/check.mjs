import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readTicket } from './read-ticket.js';

const directory = dirname(fileURLToPath(import.meta.url));
const valid = resolve(directory, 'fixtures/open-ticket.json');
const invalid = resolve(directory, 'fixtures/malformed.json');
const missing = resolve(directory, 'fixtures/does-not-exist.json');
const script = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(directory, 'solution.js');

function run(scriptPath, ...args) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 5000,
    maxBuffer: 100_000,
  });
  if (result.error) throw result.error;
  return result;
}

function fromCallback(filePath) {
  let calledBeforeReturn = false;
  const pending = new Promise((resolveResult) => {
    readTicket(filePath, (error, ticket) => {
      calledBeforeReturn = true;
      resolveResult({ error, ticket });
    });
  });
  assert.equal(calledBeforeReturn, false, 'readFile callback ran before the caller returned');
  return pending;
}

test('the example continues before its file callback runs', () => {
  const result = run(resolve(directory, 'example.js'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout,
    '1. Request the ticket\n2. Continue running this script\n3. Ticket #42: Cannot sign in\n');
});

test('readTicket reports a successful parsed ticket through (null, ticket)', async () => {
  const { error, ticket } = await fromCallback(valid);
  assert.equal(error, null);
  assert.deepEqual(ticket, { id: 42, title: 'Cannot sign in', status: 'open' });
});

test('a missing file goes through the first callback argument', async () => {
  const { error, ticket } = await fromCallback(missing);
  assert.equal(error?.code, 'ENOENT');
  assert.equal(ticket, undefined);
});

test('malformed JSON is also delivered to the callback, not thrown to the caller', async () => {
  const { error, ticket } = await fromCallback(invalid);
  assert.ok(error instanceof SyntaxError);
  assert.equal(ticket, undefined);
});

test('the lab program formats the successful ticket once', () => {
  const result = run(script, valid);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '#42 [open] Cannot sign in\n');
});

test('the lab program exits nonzero and reports a missing file', () => {
  const result = run(script, missing);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Could not load ticket: ENOENT\n');
});

test('the lab program exits nonzero and reports invalid JSON', () => {
  const result = run(script, invalid);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Could not load ticket: SyntaxError\n');
});

test('the lab program explains a missing argument without accessing a file', () => {
  const result = run(script);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /^Usage: node \S+ <ticket-file>\n$/);
});
