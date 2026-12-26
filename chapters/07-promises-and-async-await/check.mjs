import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTicket } from './read-ticket.js';

const directory = dirname(fileURLToPath(import.meta.url));
const open = resolve(directory, 'fixtures/open-ticket.json');
const resolved = resolve(directory, 'fixtures/resolved-ticket.json');
const missing = resolve(directory, 'fixtures/does-not-exist.json');
const malformed = resolve(directory, 'fixtures/malformed.json');
const candidate = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(directory, 'solution.js');

function run(...args) {
  const result = spawnSync(process.execPath, args, {
    cwd: directory,
    encoding: 'utf8',
    timeout: 5000,
    maxBuffer: 100_000,
  });
  if (result.error) throw result.error;
  return result;
}

test('an async ticket reader fulfills with parsed data', async () => {
  const pending = readTicket(open);
  assert.ok(pending instanceof Promise);
  assert.deepEqual(await pending, { id: 42, title: 'Cannot sign in', status: 'open' });
});

test('a missing file rejects with ENOENT', async () => {
  await assert.rejects(readTicket(missing), { code: 'ENOENT' });
});

test('invalid JSON rejects with SyntaxError', async () => {
  await assert.rejects(readTicket(malformed), SyntaxError);
});

test('Promise.all returns results in input order, independent of completion order', async () => {
  let finishFirst;
  let finishSecond;
  const first = new Promise((resolveValue) => { finishFirst = resolveValue; });
  const second = new Promise((resolveValue) => { finishSecond = resolveValue; });
  const combined = Promise.all([first, second]);
  finishSecond('second');
  finishFirst('first');
  assert.deepEqual(await combined, ['first', 'second']);
});

test('a rejected Promise.all does not cancel other started work', async () => {
  let finishOther;
  const other = new Promise((resolveValue) => { finishOther = resolveValue; });
  const combined = Promise.all([Promise.reject(new Error('ticket unavailable')), other]);
  await assert.rejects(combined, /ticket unavailable/);
  finishOther('still finished');
  assert.equal(await other, 'still finished');
});

test('the example schedules both reads before awaiting', () => {
  const result = run(resolve(directory, 'example.js'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout,
    '1. Request both tickets\n2. Continue while the reads are pending\n3. Tickets in input order: #42, #17\n');
});

test('the lab formats two tickets in argument order', () => {
  const result = run(candidate, open, resolved);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '#42 [open] Cannot sign in\n#17 [resolved] Invoice updated\n');
});

test('the lab starts both reads before either finishes', () => {
  const preload = new URL('./fixtures/concurrent-reads.mjs', import.meta.url);
  const result = run('--import', preload.href, candidate, open, resolved);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '#42 [open] Cannot sign in\n#17 [resolved] Invoice updated\n');
});

test('reversing the inputs reverses the output', () => {
  const result = run(candidate, resolved, open);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '#17 [resolved] Invoice updated\n#42 [open] Cannot sign in\n');
});

test('the lab reports a missing file without partial successful output', () => {
  const result = run(candidate, open, missing);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Could not load tickets: ENOENT\n');
});

test('the lab reports malformed JSON without partial successful output', () => {
  const result = run(candidate, malformed, resolved);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Could not load tickets: SyntaxError\n');
});

test('the lab rejects missing or extra arguments', () => {
  for (const args of [[], [open], [open, resolved, open]]) {
    const result = run(candidate, ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^Usage: node \S+ <first-ticket> <second-ticket>\n$/);
  }
});
