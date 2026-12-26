import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const chapterDir = fileURLToPath(new URL('.', import.meta.url));
const dbDir = fileURLToPath(new URL('../29-postgresql-in-a-disposable-local-environment/', import.meta.url));
const composeFile = join(dbDir, 'compose.yaml');
const projectName = process.env.DESK_PG_PROJECT_NAME || basename(dbDir);

const args = process.argv.slice(2);
const requested = args[0] ?? 'solution.sql';
const candidate = requested.startsWith('./') ? requested.slice(2) : requested;

if (args.length > 1 || !/^[a-zA-Z0-9_-]+\.sql$/.test(candidate)) {
  console.error('Usage: node check.mjs [starter.sql|solution.sql|your-answer.sql]');
  process.exit(2);
}

let answer;
try {
  const path = join(chapterDir, candidate);
  const stats = lstatSync(path);
  if (!stats.isFile() || stats.isSymbolicLink() || stats.size === 0 || stats.size > 64 * 1024) {
    throw new Error('invalid candidate');
  }
  answer = readFileSync(path, 'utf8');
  if (answer.includes('\0') || /^\s*\\/m.test(answer) ||
      /(?:^|;)\s*(?:BEGIN|START\s+TRANSACTION|COMMIT|ROLLBACK|END)\b/im.test(answer)) {
    throw new Error('disallowed script control');
  }
} catch {
  console.error('The answer must be a nonempty, regular .sql file in this chapter (max 64 KiB), without psql commands or transaction control.');
  process.exit(2);
}

// The answer is intended for trusted, disposable lab SQL, not for hostile input.
// Keep all ordinary DDL and DML in one psql session and one transaction.
const assertions = readFileSync(new URL('./assertions.sql', import.meta.url), 'utf8');
const script = [
  'BEGIN;',
  "SET LOCAL statement_timeout = '5000ms';",
  "SET LOCAL lock_timeout = '2000ms';",
  'CREATE SCHEMA desk_ch30_lab;',
  "SELECT 'CH30_SETUP_CONFIRMED';",
  answer,
  assertions,
  "SELECT 'CH30_ASSERTIONS_PASSED';",
  'ROLLBACK;',
  // Check the database *after* the rollback, not just the SQL sent to psql.
  `DO $ch30_cleanup$
BEGIN
  IF to_regnamespace('desk_ch30_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch30_cleanup$;`,
  "SELECT 'CH30_CLEANUP_CONFIRMED';",
  '',
].join('\n');

const result = spawnSync('docker', [
  'compose', '--file', composeFile, '--project-name', projectName,
  'exec', '-T', 'db', 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1',
  '-U', 'desk_local', '-d', 'support_desk', '-f', '-',
], {
  cwd: dbDir,
  input: script,
  encoding: 'utf8',
  timeout: 30_000,
  maxBuffer: 64 * 1024,
});

const outputLines = result.stdout?.split(/\r?\n/) ?? [];
const setupAt = outputLines.indexOf('CH30_SETUP_CONFIRMED');
const assertionsAt = outputLines.indexOf('CH30_ASSERTIONS_PASSED');
const cleanupAt = outputLines.indexOf('CH30_CLEANUP_CONFIRMED');
const passed = setupAt >= 0 && assertionsAt > setupAt && cleanupAt > assertionsAt;

// With ON_ERROR_STOP, psql returns 3 for SQL errors. The setup marker
// tells us whether that error happened before PostgreSQL reached the answer.
const scriptRejected = result.status === 3 && setupAt >= 0;

if (result.error || (result.status !== 0 && !scriptRejected)) {
  const kind = result.error ? 'Docker execution failed or timed out' :
    result.status === 3 ? 'PostgreSQL could not prepare the lab schema' :
      'the disposable PostgreSQL session did not finish';
  console.error(`SETUP: ${kind} (database output withheld).`);
  console.error('Start the Chapter 29 training database and check for an existing desk_ch30_lab schema.');
  process.exitCode = 2;
} else if (scriptRejected || !passed) {
  const kind = scriptRejected ? 'PostgreSQL rejected the answer or a lab assertion (psql exit 3)' : 'a verification marker was missing or out of order';
  console.error(`FAIL: ${kind} (database output withheld).`);
  process.exitCode = 1;
} else {
  console.log('PASS: sample rows, required keys, rejected orphan/duplicate inserts, and rollback cleanup check.');
}
