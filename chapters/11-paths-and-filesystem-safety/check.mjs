import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, before, after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const answerURL = process.argv[2]
  ? pathToFileURL(path.resolve(process.argv[2]))
  : new URL('./solution.js', import.meta.url);
const { readTicket } = await import(answerURL.href);

let temp;
let root;
let outside;

before(async () => {
  temp = await mkdtemp(path.join(tmpdir(), 'node-by-node-11 # '));
  root = path.join(temp, 'tickets');
  outside = path.join(temp, 'tickets-archive');
  await mkdir(path.join(root, 'nested'), { recursive: true });
  await mkdir(outside);
  await writeFile(path.join(root, '42.json'), '{"id":42,"status":"open"}');
  await writeFile(path.join(root, 'nested', '17.json'), '{"id":17}');
  await writeFile(path.join(root, 'broken.json'), '{not json}');
  await writeFile(path.join(outside, 'secret.json'), '{"secret":true}');
  await writeFile(path.join(temp, 'private.json'), '{"private":true}');
  await symlink('42.json', path.join(root, 'inside-link.json'));
  await symlink(path.join(outside, 'secret.json'), path.join(root, 'outside-link.json'));
  await symlink(outside, path.join(root, 'outside-directory'));
});

after(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

test('reads a permitted ticket', async () => {
  assert.deepEqual(await readTicket(root, '42.json'), { id: 42, status: 'open' });
});

test('reads a nested ticket', async () => {
  assert.deepEqual(await readTicket(root, 'nested/17.json'), { id: 17 });
});

test('an in-root symlink to a ticket works', async () => {
  assert.equal((await readTicket(root, 'inside-link.json')).id, 42);
});

test('rejects invalid root and file arguments', async () => {
  await assert.rejects(readTicket('.', '42.json'), TypeError);
  await assert.rejects(readTicket(root, ''), TypeError);
  await assert.rejects(readTicket(root, null), TypeError);
});

test('rejects a parent traversal attempt', async () => {
  await assert.rejects(readTicket(root, '../private.json'), /escapes/);
});

test('rejects an absolute input path', async () => {
  await assert.rejects(readTicket(root, path.join(root, '42.json')), Error);
});

test('rejects paths resolving to the root itself', async () => {
  await assert.rejects(readTicket(root, '.'), /escapes/);
});

test('rejects sibling directories with the same prefix', async () => {
  await assert.rejects(readTicket(root, '../tickets-archive/secret.json'), /escapes/);
});

test('rejects an in-root symlink to an outside file', async () => {
  await assert.rejects(readTicket(root, 'outside-link.json'), /escapes/);
});

test('rejects an in-root symlink to an outside directory', async () => {
  await assert.rejects(readTicket(root, 'outside-directory/secret.json'), /escapes/);
});

test('preserves a missing-file error', async () => {
  await assert.rejects(readTicket(root, 'missing.json'), { code: 'ENOENT' });
});

test('preserves malformed JSON failure', async () => {
  await assert.rejects(readTicket(root, 'broken.json'), SyntaxError);
});

test('file URL conversion handles spaces and # characters', async () => {
  const filePath = path.join(root, '42.json');
  assert.equal(fileURLToPath(pathToFileURL(filePath)), filePath);
  assert.equal((await readFile(pathToFileURL(filePath), 'utf8')).includes('"id":42'), true);
});

test('example reads module-relative data from another cwd', () => {
  const entry = fileURLToPath(new URL('./example.js', import.meta.url));
  const result = spawnSync(process.execPath, [entry], { cwd: temp, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Ticket: #42 \(open\)/);
  assert.match(result.stdout, /Module-relative path is absolute: true/);
  assert.match(result.stdout, /Path\/URL round trip: true/);
});
