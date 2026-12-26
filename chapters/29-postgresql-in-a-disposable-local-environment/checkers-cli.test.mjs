import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, chmod, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const chapterDir = fileURLToPath(new URL('.', import.meta.url));
const password = 'mock-only-password';

// This tiny Docker stand-in validates CLI plumbing. It never starts PostgreSQL.
const fakeDocker = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const expectedFile = path.join(process.env.CHAPTER_DIR, 'compose.yaml');
if (args[0] !== 'compose' || args[1] !== '--file' || args[2] !== expectedFile ||
    path.resolve(process.cwd()) !== path.resolve(process.env.CHAPTER_DIR) ||
    args[3] !== '--project-name' || args[4] !== path.basename(process.env.CHAPTER_DIR)) {
  console.error('Wrong Compose file or working directory');
  process.exit(70);
}
const command = args[5];
if (command === 'exec') {
  if (!args.includes('db') || !args.includes('psql')) process.exit(70);
  const sql = args[args.indexOf('-c') + 1];
  if (process.env.MOCK_SPILL === 'exit') {
    process.stdout.write(process.env.DESK_PG_PASSWORD + '\\n');
    console.error('simulated Docker failure: ' + process.env.DESK_PG_PASSWORD);
    process.exit(70);
  }
  if (sql === 'SELECT note FROM lab_marker WHERE id = 1') {
    process.stdout.write('The volume keeps this row\\n');
  } else if (sql === 'SELECT note FROM lab_marker WHERE id = 2') {
    process.stdout.write((process.env.MOCK_SPILL === 'note' ? process.env.DESK_PG_PASSWORD : 'My lab row survives') + '\\n');
  } else {
    process.exit(70);
  }
} else if (command === 'run') {
  if (!args.includes('--no-deps') || !args.includes('client') ||
      args[args.indexOf('-h') + 1] !== 'db' || !args.includes('PGPASSWORD')) {
    process.exit(70);
  }
  fs.appendFileSync(process.env.DOCKER_CALL_LOG, 'client\\n');
  if (process.env.PGPASSWORD === process.env.DESK_PG_PASSWORD ||
      process.env.MOCK_ACCEPT_WRONG === '1') {
    process.stdout.write('desk_local|support_desk\\n');
  } else {
    console.error('FATAL: password authentication failed for user desk_local');
    process.exit(2);
  }
} else {
  process.exit(70);
}
`;

async function withFakeDocker(run) {
  const temp = await mkdtemp(join(tmpdir(), 'node-by-node-ch29-'));
  try {
    const docker = join(temp, 'docker');
    await writeFile(docker, fakeDocker);
    await chmod(docker, 0o755);
    const env = {
      ...process.env,
      PATH: `${temp}:${process.env.PATH ?? ''}`,
      CHAPTER_DIR: chapterDir,
      DOCKER_CALL_LOG: join(temp, 'calls.txt'),
      DESK_PG_PASSWORD: password,
      // Deliberately misleading. The checkers must explicitly select their file.
      COMPOSE_FILE: join(temp, 'wrong-compose.yaml'),
      COMPOSE_PROJECT_NAME: 'unrelated-project',
    };
    return await run({ temp, env });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

function runChecker(filename, env, cwd, ...args) {
  return spawnSync(process.execPath, [join(chapterDir, filename), ...args], {
    cwd, env, encoding: 'utf8', timeout: 15_000,
  });
}

test('read-only checker selects its chapter Compose file from another directory', async () => {
  await withFakeDocker(({ temp, env }) => {
    // --persisted is read-only; full SQL behavior needs actual PostgreSQL.
    const persisted = spawnSync(process.execPath, [join(chapterDir, 'check.mjs'), '--persisted'], {
      cwd: temp, env, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(persisted.status, 0, persisted.stderr);
    assert.match(persisted.stdout, /^PASS:/);
  });
});

test('authentication checker pins Compose context and rejects a wrong password', async () => {
  await withFakeDocker(async ({ temp, env }) => {
    const result = runChecker('check-auth.mjs', env, temp);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^PASS:/);
    const calls = await readFile(join(temp, 'calls.txt'), 'utf8');
    assert.equal(calls, 'client\nclient\nclient\n');
  });
});

test('authentication checker rejects a client that accepts the wrong password', async () => {
  await withFakeDocker(({ temp, env }) => {
    const result = runChecker('check-auth.mjs', { ...env, MOCK_ACCEPT_WRONG: '1' }, temp);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /wrong-password attempt/);
    assert.doesNotMatch(result.stderr, /mock-only-password/);
  });
});

test('SQL checker refuses a parent-directory answer without calling Docker', async () => {
  await withFakeDocker(async ({ temp, env }) => {
    const result = spawnSync(process.execPath, [join(chapterDir, 'check.mjs'), '../other.sql'], {
      cwd: temp, env, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage:/);
    await assert.rejects(readFile(join(temp, 'calls.txt')));
  });
});


test('SQL checker does not echo Docker stdout or stderr on failure', async () => {
  await withFakeDocker(({ temp, env }) => {
    const checked = runChecker('check.mjs', { ...env, MOCK_SPILL: 'exit' }, temp);
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /psql expected exit 0, got 70/);
    assert.doesNotMatch(checked.stdout + checked.stderr, /mock-only-password/);
  });
});

test('SQL checker does not echo an unexpected database value on failure', async () => {
  await withFakeDocker(({ temp, env }) => {
    const checked = runChecker('check.mjs', { ...env, MOCK_SPILL: 'note' }, temp, '--persisted');
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /Marker 2 note/);
    assert.doesNotMatch(checked.stdout + checked.stderr, /mock-only-password/);
  });
});
