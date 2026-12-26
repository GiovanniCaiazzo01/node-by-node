import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { saveTicket as saveReference } from './solution.js';

const answerURL = process.argv[2]
  ? pathToFileURL(path.resolve(process.argv[2]))
  : new URL('./solution.js', import.meta.url);
const { saveTicket } = await import(answerURL.href);

const ticket = { id: 42, title: 'Cannot sign in', status: 'open' };

async function withDirectory(run) {
  const directory = await mkdtemp(path.join(tmpdir(), 'node-by-node-12-'));
  try {
    return await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const json = (directory, id) => readFile(path.join(directory, `${id}.json`), 'utf8');

test('creates a ticket file and returns its path', () => withDirectory(async (directory) => {
  const filename = await saveTicket(directory, ticket);
  assert.equal(filename, path.join(directory, '42.json'));
  assert.deepEqual(JSON.parse(await json(directory, 42)), ticket);
  assert.ok((await json(directory, 42)).endsWith('\n'));
}));

test('replaces an existing ticket instead of appending JSON', () => withDirectory(async (directory) => {
  await writeFile(path.join(directory, '42.json'), 'old data that is longer than JSON');
  await saveTicket(directory, { ...ticket, status: 'resolved' });
  assert.deepEqual(JSON.parse(await json(directory, 42)), { ...ticket, status: 'resolved' });
}));

test('a second, sequential update leaves one latest snapshot', () => withDirectory(async (directory) => {
  await saveTicket(directory, ticket);
  await saveTicket(directory, { ...ticket, status: 'in_progress' });
  assert.equal(JSON.parse(await json(directory, 42)).status, 'in_progress');
  assert.deepEqual(await readdir(directory), ['42.json']);
}));

test('ignores unapproved input fields and serializes special text', () => withDirectory(async (directory) => {
  await saveTicket(directory, { ...ticket, title: 'Hello "world"\n../secret', ownerId: 999 });
  assert.deepEqual(JSON.parse(await json(directory, 42)), {
    id: 42, title: 'Hello "world"\n../secret', status: 'open',
  });
}));

test('rejects relative or invalid directory paths', () => withDirectory(async (directory) => {
  for (const root of ['.', '', null, 12]) {
    await assert.rejects(saveTicket(root, ticket), TypeError);
  }
  assert.deepEqual(await readdir(directory), []);
}));

test('rejects unsafe ticket identifiers', () => withDirectory(async (directory) => {
  for (const id of [0, -1, 2.5, Number.MAX_SAFE_INTEGER + 1, '../secret', null]) {
    await assert.rejects(saveTicket(directory, { ...ticket, id }), TypeError);
  }
  assert.deepEqual(await readdir(directory), []);
}));

test('rejects missing, empty or oversized titles', () => withDirectory(async (directory) => {
  for (const title of [undefined, '', '   ', 7, 'x'.repeat(121)]) {
    await assert.rejects(saveTicket(directory, { ...ticket, title }), TypeError);
  }
  assert.deepEqual(await readdir(directory), []);
}));

test('rejects unknown status and malformed ticket shapes', () => withDirectory(async (directory) => {
  for (const input of [null, [], 'text', { ...ticket, status: 'archived' }, { ...ticket, status: null }]) {
    await assert.rejects(saveTicket(directory, input), TypeError);
  }
  assert.deepEqual(await readdir(directory), []);
}));

test('missing destination directory reports ENOENT', () => withDirectory(async (directory) => {
  await assert.rejects(saveTicket(path.join(directory, 'missing'), ticket), { code: 'ENOENT' });
  assert.deepEqual(await readdir(directory), []);
}));

test('failed rename preserves a directory at the target and cleans the temp file', () => withDirectory(async (directory) => {
  await mkdir(path.join(directory, '42.json'));
  await assert.rejects(saveTicket(directory, ticket));
  assert.equal((await stat(path.join(directory, '42.json'))).isDirectory(), true);
  assert.deepEqual(await readdir(directory), ['42.json']);
}));

test('the reference preserves the first write or close failure', () => withDirectory(async (directory) => {
  const target = path.join(directory, '42.json');
  await writeFile(target, 'previous snapshot');
  const writeError = new Error('could not write the temporary file');
  const closeError = new Error('could not close the temporary file');
  const originalOpen = fs.open;
  let closed = 0;
  let failWrite = false;

  fs.open = async (filename, ...options) => {
    const handle = await originalOpen(filename, ...options);
    if (typeof filename === 'string' && path.dirname(filename) === directory) {
      const close = handle.close.bind(handle);
      if (failWrite) handle.writeFile = async () => { throw writeError; };
      handle.close = async () => {
        await close();
        closed++;
        throw closeError;
      };
    }
    return handle;
  };
  syncBuiltinESMExports();
  try {
    for (const firstError of [closeError, writeError]) {
      failWrite = firstError === writeError;
      await assert.rejects(saveReference(directory, ticket), error => error === firstError);
      assert.equal(await json(directory, 42), 'previous snapshot');
      assert.deepEqual(await readdir(directory), ['42.json']);
    }
  } finally {
    fs.open = originalOpen;
    syncBuiltinESMExports();
  }
  assert.equal(closed, 2);
}));

test('an unrelated ticket is not modified', () => withDirectory(async (directory) => {
  await writeFile(path.join(directory, '17.json'), '{"id":17}\n');
  await saveTicket(directory, ticket);
  assert.equal(await json(directory, 17), '{"id":17}\n');
}));

test('running the example prints all three read forms and a saved snapshot', () => {
  const file = fileURLToPath(new URL('./example.js', import.meta.url));
  const result = spawnSync(process.execPath, [file], { encoding: 'utf8', cwd: tmpdir() });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'Sync: #42\nCallback: #42\nPromise: #42\nSaved: resolved\n');
});
