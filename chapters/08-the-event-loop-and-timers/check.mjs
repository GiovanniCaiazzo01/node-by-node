import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const fixtures = (name) => resolve(directory, 'fixtures', name);
const candidate = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(directory, 'solution.js');

function run(script, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 5000,
    maxBuffer: 100_000,
  });
  if (result.error) throw result.error;
  return result;
}

const success = (id) =>
  '1. Started ticket read\n2. Doing other work\n3. Read ticket #' + id + '\n' +
  '4. Check: ready to show ticket\n5. Timer: follow-up\n';

test('example resumes after I/O and executes immediate before timer', () => {
  const result = run(resolve(directory, 'example.js'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '1. Request ticket file\n2. Continue synchronous work\n' +
    '3. File callback: ticket #42\n4. Immediate after I/O\n5. Timer after I/O\n');
});

test('top-level timeout and immediate both run; their order is not asserted', () => {
  const result = run(resolve(directory, 'top-level.js'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trim().split('\n').sort(), ['immediate', 'timeout']);
});

test('long synchronous work prevents the timer callback from running during it', () => {
  const result = run(resolve(directory, 'late-timer.js'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, '1. Schedule a timer\n2. Synchronous work finishes\n3. Timer callback runs\n');
});

test('the reference lab processes the open ticket', () => {
  const result = run(candidate, fixtures('open-ticket.json'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, success(42));
});

test('the reference lab uses the actual id from a second file', () => {
  const result = run(candidate, fixtures('resolved-ticket.json'));
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, success(17));
});

test('the reference lab handles a new valid ticket', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'support-desk-eventloop-'));
  try {
    const path = join(temporary, 'ticket.json');
    writeFileSync(path, JSON.stringify({ id: 583, status: 'open', title: 'New issue' }));
    const result = run(candidate, path);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, success(583));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test('missing file reports ENOENT and schedules no follow-up', () => {
  const result = run(candidate, fixtures('not-found.json'));
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '1. Started ticket read\n2. Doing other work\n');
  assert.equal(result.stderr, 'Could not load ticket: ENOENT\n');
});

test('invalid JSON reports SyntaxError and schedules no follow-up', () => {
  const result = run(candidate, fixtures('malformed.json'));
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '1. Started ticket read\n2. Doing other work\n');
  assert.equal(result.stderr, 'Could not load ticket: SyntaxError\n');
});

test('invalid argument counts report usage and exit status 2', () => {
  for (const args of [[], [fixtures('open-ticket.json'), fixtures('resolved-ticket.json')]]) {
    const result = run(candidate, ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Usage: node lab-answer.js <ticket-file>\n');
  }
});
