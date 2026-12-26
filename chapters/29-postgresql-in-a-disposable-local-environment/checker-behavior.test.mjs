import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const chapterDir = fileURLToPath(new URL('.', import.meta.url));

// A deliberately small model of the checker's expected CLI exchanges.
// This is NOT a SQL interpreter and never contacts Docker or PostgreSQL.
const fakeDocker = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args[0] !== 'compose' || args[1] !== '--file' ||
    args[2] !== path.join(process.env.CHAPTER_DIR, 'compose.yaml') ||
    path.resolve(process.cwd()) !== path.resolve(process.env.CHAPTER_DIR) ||
    args[3] !== '--project-name' || args[4] !== path.basename(process.env.CHAPTER_DIR) ||
    args[5] !== 'exec' || args[6] !== '-T' || args[7] !== 'db' ||
    args[8] !== 'psql' || !args.includes('ON_ERROR_STOP=1')) process.exit(70);
const flag = args.includes('-f') ? '-f' : '-c';
const command = args[args.indexOf(flag) + 1];
if (!command) process.exit(70);
const state = JSON.parse(fs.readFileSync(process.env.MOCK_STATE, 'utf8'));
fs.appendFileSync(process.env.MOCK_LOG, command + '\\n');
if (flag === '-f') {
  if (command === '/book/sql/01_setup.sql') {
    state['1'] ??= 'The volume keeps this row';
  } else if (command === '/book/sql/03_expected_error.sql') {
    process.exit(process.env.MOCK_WRONG_ERROR_STATUS === '1' ? 1 : 3);
  } else if (command === '/book/lab/solution.sql') {
    state['2'] ??= 'My lab row survives';
  } else if (command === '/book/lab/unsafe-update.sql') {
    state['2'] = 'My lab row survives';
  } else if (command !== '/book/lab/starter.sql') {
    process.exit(70);
  }
} else if (command === 'DELETE FROM lab_marker WHERE id = 2') {
  delete state['2'];
} else if (command.startsWith('INSERT INTO lab_marker (id, note) VALUES (2,') && command.includes('Keep this existing note')) {
  state['2'] = 'Keep this existing note';
} else if (command === 'SELECT note FROM lab_marker WHERE id = 1') {
  if (state['1'] !== undefined) process.stdout.write(state['1'] + '\\n');
} else if (command === 'SELECT note FROM lab_marker WHERE id = 2') {
  if (state['2'] !== undefined) process.stdout.write(state['2'] + '\\n');
} else if (command === 'SELECT 1') {
  process.stdout.write('1\\n');
} else {
  process.exit(70);
}
fs.writeFileSync(process.env.MOCK_STATE, JSON.stringify(state));
`;

async function withModel(run, initial = {}) {
  const temp = await mkdtemp(join(tmpdir(), 'node-by-node-ch29-model-'));
  try {
    const docker = join(temp, 'docker');
    await writeFile(docker, fakeDocker);
    await chmod(docker, 0o755);
    const statePath = join(temp, 'state.json');
    const logPath = join(temp, 'calls.log');
    await writeFile(statePath, JSON.stringify(initial));
    await writeFile(logPath, '');
    const env = {
      ...process.env, PATH: temp + ':' + (process.env.PATH ?? ''),
      CHAPTER_DIR: chapterDir, MOCK_STATE: statePath, MOCK_LOG: logPath,
      COMPOSE_PROJECT_NAME: 'unrelated-project',
    };
    const invoke = (argument) => spawnSync(process.execPath,
      [join(chapterDir, 'check.mjs'), argument],
      { cwd: temp, env, encoding: 'utf8', timeout: 15_000 });
    return await run({ invoke, temp, env, statePath, logPath });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

test('reference answer satisfies the check sequence and its saved state can be read', async () => {
  await withModel(async ({ invoke, logPath }) => {
    const checked = invoke('./solution.sql');
    assert.equal(checked.status, 0, checked.stderr);
    const persisted = invoke('--persisted');
    assert.equal(persisted.status, 0, persisted.stderr);
    const calls = (await readFile(logPath, 'utf8')).trim().split('\n');
    assert.equal(calls.filter((entry) => entry === '/book/sql/01_setup.sql').length, 2);
    assert.equal(calls.filter((entry) => entry === '/book/lab/solution.sql').length, 3);
    assert.ok(calls.includes('/book/sql/03_expected_error.sql'));
    assert.equal(calls.at(-1), 'SELECT note FROM lab_marker WHERE id = 2');
  });
});

test('unfinished starter cannot pass by inheriting the seeded row', async () => {
  await withModel(({ invoke }) => {
    const checked = invoke('./starter.sql');
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /My lab row survives/);
  });
});

test('overwriting a pre-existing row fails despite successful SQL execution', async () => {
  await withModel(({ invoke }) => {
    const checked = invoke('./unsafe-update.sql');
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /must not overwrite/);
  });
});

test('persisted mode only reads and rejects missing rows', async () => {
  const existing = { 1: 'The volume keeps this row', 2: 'My lab row survives' };
  await withModel(async ({ invoke, statePath, logPath }) => {
    const checked = invoke('--persisted');
    assert.equal(checked.status, 0, checked.stderr);
    assert.deepEqual(JSON.parse(await readFile(statePath, 'utf8')), existing);
    assert.equal((await readFile(logPath, 'utf8')).trim(),
      'SELECT note FROM lab_marker WHERE id = 1\nSELECT note FROM lab_marker WHERE id = 2');
  }, existing);
  await withModel(({ invoke }) => {
    assert.equal(invoke('--persisted').status, 1);
  }, { 1: 'The volume keeps this row' });
});

test('a generic psql failure cannot impersonate the expected SQL script error', async () => {
  await withModel(({ invoke, env }) => {
    env.MOCK_WRONG_ERROR_STATUS = '1';
    const checked = invoke('./solution.sql');
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /expected exit 3, got 1/);
  });
});
