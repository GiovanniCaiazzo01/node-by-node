import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const checker = fileURLToPath(new URL('./check.mjs', import.meta.url));

// These tests deliberately do not use Docker or change the actual chapter database.
async function withSandbox(run) {
  const temp = await mkdtemp(join(tmpdir(), 'node-by-node-sql-preflight-'));
  try {
    await copyFile(checker, join(temp, 'check.mjs'));
    const docker = join(temp, 'docker');
    await writeFile(docker, `#!/usr/bin/env node
require('node:fs').appendFileSync(process.env.MOCK_LOG, 'docker invoked\\n');
process.exit(70);
`);
    await chmod(docker, 0o755);
    const log = join(temp, 'calls.log');
    await writeFile(log, '');
    const env = { ...process.env, PATH: `${temp}:${process.env.PATH ?? ''}`, MOCK_LOG: log };
    const invoke = (...args) => spawnSync(process.execPath, [join(temp, 'check.mjs'), ...args], {
      cwd: temp, env, encoding: 'utf8', timeout: 10_000,
    });
    const calls = () => readFile(log, 'utf8');
    await run({ temp, invoke, calls });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

test('a missing or empty candidate fails before any Docker command', async () => {
  await withSandbox(async ({ temp, invoke, calls }) => {
    assert.equal(invoke('./missing.sql').status, 2);
    await writeFile(join(temp, 'empty.sql'), '');
    assert.equal(invoke('empty.sql').status, 2);
    assert.equal(await calls(), '');
  });
});

test('a symlink or oversized SQL file fails before changing the database', async () => {
  await withSandbox(async ({ temp, invoke, calls }) => {
    await writeFile(join(temp, 'real.sql'), 'SELECT 1;\n');
    await symlink('real.sql', join(temp, 'link.sql'));
    assert.equal(invoke('link.sql').status, 2);
    await writeFile(join(temp, 'large.sql'), 'x'.repeat(64 * 1024 + 1));
    assert.equal(invoke('large.sql').status, 2);
    assert.equal(await calls(), '');
  });
});

test('an existing SQL file reaches Docker, and persisted mode skips candidate preflight', async () => {
  await withSandbox(async ({ temp, invoke, calls }) => {
    await writeFile(join(temp, 'valid.sql'), 'SELECT 1;\n');
    const candidate = invoke('valid.sql');
    assert.equal(candidate.status, 1);
    assert.match(candidate.stderr, /expected exit 0, got 70/);
    const persisted = invoke('--persisted');
    assert.equal(persisted.status, 1);
    assert.match(persisted.stderr, /expected exit 0, got 70/);
    assert.equal(await calls(), 'docker invoked\ndocker invoked\n');
  });
});
