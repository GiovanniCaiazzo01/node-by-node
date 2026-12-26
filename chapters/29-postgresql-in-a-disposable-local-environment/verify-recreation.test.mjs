import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// Fake Docker validates lifecycle orchestration, not real database behavior.
const fakeDocker = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const a = process.argv.slice(2);
const state = JSON.parse(fs.readFileSync(process.env.STATE, 'utf8'));
if (a[0] !== 'compose' || a[1] !== '--file' ||
    a[2] !== process.cwd() + '/compose.yaml' ||
    a[3] !== '--project-name' || a[4] !== path.basename(process.cwd())) process.exit(70);
const [verb, ...args] = a.slice(5);
fs.appendFileSync(process.env.LOG, verb + '\\n');
function save() { fs.writeFileSync(process.env.STATE, JSON.stringify(state)); }
if (verb === 'ps') {
  if (args.join(' ') === '--quiet db') {
    if (state.id) process.stdout.write(state.id + '\\n');
  } else process.exit(70);
} else if (verb === 'exec') {
  if (!state.id || !args.includes('ON_ERROR_STOP=1')) process.exit(70);
  const query = args[args.indexOf('-c') + 1];
  if (query === 'SELECT note FROM lab_marker WHERE id = 1') {
    process.stdout.write('The volume keeps this row\\n');
  } else if (query === 'SELECT note FROM lab_marker WHERE id = 2') {
    if (process.env.MODE !== 'missing-before' || state.recreated) {
      if (process.env.MODE !== 'missing-after' || !state.recreated) process.stdout.write('My lab row survives\\n');
    }
  } else process.exit(70);
} else if (verb === 'run') {
  if (!state.id || !args.includes('client') || !args.includes('--no-deps')) process.exit(70);
  if (process.env.PGPASSWORD !== process.env.DESK_PG_PASSWORD) {
    console.error('FATAL: password authentication failed');
    process.exit(2);
  }
  process.stdout.write('desk_local|support_desk\\n');
} else if (verb === 'up') {
  // The helper must not tear down the full project or start dependencies.
  if (args.join(' ') !== '-d --wait --wait-timeout 90 --force-recreate --no-deps db') process.exit(70);
  state.id = process.env.MODE === 'unchanged' ? 'a'.repeat(64) : 'b'.repeat(64);
  state.recreated = true;
  save();
} else process.exit(70);
`;

async function check(mode, initial = 'a'.repeat(64), password = 'mock-password') {
  const dir = await mkdtemp(join(tmpdir(), 'ch29-recreate-'));
  try {
    for (const f of ['verify-recreation.mjs', 'check.mjs', 'check-auth.mjs']) {
      await copyFile(new URL(f, import.meta.url), join(dir, f));
    }
    await writeFile(join(dir, 'compose.yaml'), 'services:\n  db:\n    image: postgres:18\n');
    await writeFile(join(dir, 'docker'), fakeDocker);
    await chmod(join(dir, 'docker'), 0o755);
    const state = join(dir, 'state.json');
    const log = join(dir, 'log');
    await writeFile(state, JSON.stringify({ id: initial, recreated: false,
      otherServiceId: mode === 'other-service' ? 'c'.repeat(64) : null }));
    await writeFile(log, '');
    const result = spawnSync(process.execPath, [join(dir, 'verify-recreation.mjs')], {
      cwd: tmpdir(), encoding: 'utf8', timeout: 30_000,
      env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}`, MODE: mode,
        STATE: state, LOG: log, DESK_PG_PASSWORD: password, COMPOSE_FILE: join(dir, 'wrong.yaml'), COMPOSE_PROJECT_NAME: 'unrelated-project' },
    });
    return { result, calls: (await readFile(log, 'utf8')).trim().split('\n'),
      saved: JSON.parse(await readFile(state, 'utf8')) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('verifies both sides of a service-scoped container ID change in its command model', async () => {
  const { result, calls, saved } = await check('ok');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^PASS: db container ID changed/);
  assert.deepEqual(calls.filter(c => c === 'down' || c === 'up'), ['up']);
  assert.equal(calls.filter(c => c === 'exec').length, 4);
  assert.equal(calls.filter(c => c === 'run').length, 6);
  assert.equal(calls.filter(c => c === 'ps').length, 2);
  assert.equal(saved.id, 'b'.repeat(64));
  assert.doesNotMatch(result.stdout + result.stderr, /mock-password/);
});

test('refuses missing configuration or missing running db without recreation', async () => {
  const noPassword = await check('ok', 'a'.repeat(64), '');
  assert.equal(noPassword.result.status, 2);
  assert.deepEqual(noPassword.calls, ['']);
  const noDb = await check('ok', null);
  assert.equal(noDb.result.status, 1);
  assert.deepEqual(noDb.calls, ['ps']);
});

test('missing rows before replacement prevent disruption', async () => {
  const { result, calls } = await check('missing-before');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Before recreation: read-only marker check/);
  assert.ok(!calls.includes('up'));
});

test('unchanged container ID cannot masquerade as recreation', async () => {
  const { result, calls } = await check('unchanged');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /container ID did not change/);
  assert.equal(calls.filter(c => c === 'exec').length, 2);
});

test('missing rows after recreation fail rather than printing PASS', async () => {
  const { result, calls } = await check('missing-after');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /After recreation: read-only marker check/);
  assert.deepEqual(calls.filter(c => c === 'down' || c === 'up'), ['up']);
  assert.doesNotMatch(result.stdout, /PASS:/);
});

test('a second service does not trigger a project-wide down or a dependent startup', async () => {
  const { result, calls, saved } = await check('other-service');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(calls.filter(c => c === 'down' || c === 'up'), ['up']);
  assert.equal(calls.filter(c => c === 'ps').length, 2);
  assert.equal(saved.id, 'b'.repeat(64));
  assert.equal(saved.otherServiceId, 'c'.repeat(64));
});
