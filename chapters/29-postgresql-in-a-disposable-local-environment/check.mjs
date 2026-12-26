import { spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Bind Compose to this chapter, even when Node is launched from another directory.
const chapterDir = fileURLToPath(new URL('.', import.meta.url));
const composeFile = fileURLToPath(new URL('./compose.yaml', import.meta.url));
const projectName = basename(chapterDir);

// Only run against the disposable database supplied by this chapter.
const args = process.argv.slice(2);
const persisted = args.length === 1 && args[0] === '--persisted';
const requested = persisted ? null : args[0] ?? 'solution.sql';
const candidate = requested?.startsWith('./') ? requested.slice(2) : requested;
if ((!persisted && (args.length > 1 || !/^[a-zA-Z0-9_-]+\.sql$/.test(candidate) || basename(candidate) !== candidate)) || (persisted && args.length !== 1)) {
  console.error('Usage: node check.mjs [starter.sql|solution.sql|your-answer.sql|--persisted]');
  process.exit(2);
}

// Reject a missing, linked, empty, or unexpectedly large answer before any
// setup/DELETE queries can change the disposable training database.
if (!persisted) {
  try {
    const details = lstatSync(join(chapterDir, candidate));
    if (!details.isFile() || details.isSymbolicLink() || details.size === 0 || details.size > 64 * 1024) {
      throw new Error('not a nonempty regular file of at most 64 KiB');
    }
  } catch {
    console.error('The SQL answer must be a nonempty, regular .sql file in this chapter (maximum 64 KiB; no symlinks).');
    process.exit(2);
  }
}

function runDocker(commandArgs) {
  const result = spawnSync('docker', ['compose', '--file', composeFile, '--project-name', projectName, ...commandArgs], {
    cwd: chapterDir, encoding: 'utf8', timeout: 20_000, maxBuffer: 64 * 1024,
  });
  if (result.error) {
    throw new Error(`Docker Compose unavailable: ${result.error.message}`);
  }
  return result;
}

function psql(extraArgs, expectedStatus = 0) {
  const result = runDocker([
    'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1',
    '-U', 'desk_local', '-d', 'support_desk', '-A', '-t', ...extraArgs,
  ]);
  // Do not echo SQL output or Docker diagnostics on failure: they may contain
  // local credentials or values written by a student's SQL file.
  if (result.status !== expectedStatus) {
    throw new Error(`psql expected exit ${expectedStatus}, got ${result.status ?? 'no exit status'} (raw output withheld)`);
  }
  return result.stdout.trim();
}

function markerNote(id) {
  return psql(['-c', `SELECT note FROM lab_marker WHERE id = ${id}`]);
}

function expectValue(actual, expected, description) {
  if (actual !== expected) {
    throw new Error(`${description} did not match the expected value (database output withheld)`);
  }
}

try {
  if (!persisted) {
    // Setup must be repeatable even when the database already has marker 1.
    psql(['-f', '/book/sql/01_setup.sql']);
    psql(['-f', '/book/sql/01_setup.sql']);
    expectValue(markerNote(1), 'The volume keeps this row', 'Marker 1 note');

    // First try an existing row with a different note. An UPSERT that overwrites
    // the note would look fine on an empty table, but violates the lab contract.
    psql(['-c', 'DELETE FROM lab_marker WHERE id = 2']);
    psql(['-c', "INSERT INTO lab_marker (id, note) VALUES (2, 'Keep this existing note')"]);
    psql(['-f', `/book/lab/${candidate}`]);
    expectValue(markerNote(2), 'Keep this existing note',
      'the answer must not overwrite an existing marker');
    expectValue(markerNote(1), 'The volume keeps this row', 'Marker 1 note');

    // Now check a fresh insert and a second run. Do not let a previous solution
    // make an unfinished starter look correct.
    psql(['-c', 'DELETE FROM lab_marker WHERE id = 2']);
    psql(['-f', `/book/lab/${candidate}`]);
    expectValue(markerNote(2), 'My lab row survives', 'Marker 2 note (My lab row survives)');
    psql(['-f', `/book/lab/${candidate}`]);
  }

  expectValue(markerNote(1), 'The volume keeps this row', 'Marker 1 note');
  expectValue(markerNote(2), 'My lab row survives', 'Marker 2 note (My lab row survives)');
  if (!persisted) {
    psql(['-f', '/book/sql/03_expected_error.sql'], 3);
    expectValue(psql(['-c', 'SELECT 1']), '1', 'Query after expected SQL error');
  }
  console.log(`PASS: ${persisted ? 'markers read after the requested recreation' : 'repeatable setup, insert, non-overwrite, and expected SQL failure'}`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  console.error('Ensure Docker Compose is running and the database is healthy; see README.md.');
  process.exitCode = 1;
}
