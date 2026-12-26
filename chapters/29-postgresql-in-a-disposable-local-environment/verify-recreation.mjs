import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';

// Recreate only the training database container, preserving its named volume.
// This script does not initialize tables or write marker rows.
const chapterDir = fileURLToPath(new URL('.', import.meta.url));
const composeFile = fileURLToPath(new URL('./compose.yaml', import.meta.url));
const projectName = basename(chapterDir);

if (process.argv.length !== 2 || !process.env.DESK_PG_PASSWORD) {
  console.error('Usage: set DESK_PG_PASSWORD to the original local lab password, then run node verify-recreation.mjs (no arguments).');
  process.exit(2);
}

function run(command, args, label, timeout = 30_000) {
  const result = spawnSync(command, args, {
    cwd: chapterDir,
    env: process.env,
    encoding: 'utf8',
    timeout,
    maxBuffer: 64 * 1024,
  });
  if (result.error || result.status !== 0) {
    // Do not echo Docker/Compose output: interpolated configuration can contain secrets.
    throw new Error(`${label} failed. Inspect the local Docker/Compose state without sharing credentials.`);
  }
  return result.stdout.trim();
}

function compose(args, label, timeout) {
  return run('docker', ['compose', '--file', composeFile, '--project-name', projectName, ...args], label, timeout);
}

function containerId() {
  const output = compose(['ps', '--quiet', 'db'], 'Reading the running db container ID');
  const ids = output.split(/\s+/).filter(Boolean);
  if (ids.length !== 1 || !/^[0-9a-f]{12,64}$/i.test(ids[0])) {
    throw new Error('Expected exactly one running db container ID. Start this chapter’s database first.');
  }
  return ids[0];
}

function verifyRowsAndPassword(label) {
  run(process.execPath, [fileURLToPath(new URL('./check.mjs', import.meta.url)), '--persisted'], `${label}: read-only marker check`);
  run(process.execPath, [fileURLToPath(new URL('./check-auth.mjs', import.meta.url))], `${label}: TCP password check`, 110_000);
}

try {
  // Preconditions first: do not replace a database that has not passed the lab.
  const before = containerId();
  verifyRowsAndPassword('Before recreation');

  // Unlike "down", this command targets only db, without starting its dependencies.
  // Compose replaces the container while retaining the existing named volume.
  compose(['up', '-d', '--wait', '--wait-timeout', '90', '--force-recreate', '--no-deps', 'db'],
    'Recreating the chapter database container', 120_000);

  const after = containerId();
  if (before === after) {
    throw new Error('The db container ID did not change; recreation has not been demonstrated.');
  }
  verifyRowsAndPassword('After recreation');
  console.log('PASS: db container ID changed; both markers survived and TCP password checks passed.');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  console.error('The volume was not intentionally deleted. See README.md for safe manual recovery.');
  process.exitCode = 1;
}
