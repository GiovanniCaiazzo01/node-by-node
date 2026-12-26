import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';

// A one-off client service connects over TCP without mounting the server's data.
const chapterDir = fileURLToPath(new URL('.', import.meta.url));
const composeFile = fileURLToPath(new URL('./compose.yaml', import.meta.url));
const projectName = basename(chapterDir);
const password = process.env.DESK_PG_PASSWORD;
if (!password) {
  console.error('Set DESK_PG_PASSWORD to the password used when this disposable database was first created.');
  process.exit(2);
}

const command = [
  'compose', '--file', composeFile, '--project-name', projectName, 'run', '--rm', '--no-deps', '-T', '-e', 'PGPASSWORD',
  'client', 'psql', '-X', '-w', '-A', '-t', '-F', '|',
  '-h', 'db', '-p', '5432', '-U', 'desk_local', '-d', 'support_desk',
  '-c', 'SELECT current_user, current_database();',
];

function attempt(candidatePassword) {
  return spawnSync('docker', command, {
    cwd: chapterDir,
    env: { ...process.env, PGPASSWORD: candidatePassword },
    encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024,
  });
}

try {
  const first = attempt(password);
  if (first.error || first.status !== 0 || first.stdout.trim() !== 'desk_local|support_desk') {
    throw new Error('The correct-password TCP connection did not return the expected role and database.');
  }

  const wrong = attempt(`${password}-deliberately-incorrect`);
  if (wrong.error || wrong.status === null || wrong.status === 0 ||
      !/password authentication failed/i.test(wrong.stderr)) {
    throw new Error('The wrong-password attempt did not produce the expected PostgreSQL authentication rejection.');
  }

  // A second success rules out an ordinary server outage after the rejection.
  const again = attempt(password);
  if (again.error || again.status !== 0 || again.stdout.trim() !== 'desk_local|support_desk') {
    throw new Error('The correct-password connection failed after the rejected attempt.');
  }
  console.log('PASS: a separate client connected over TCP; the wrong password was rejected.');
} catch (error) {
  // Do not print subprocess output; container/Compose diagnostics may include secrets.
  console.error(`FAIL: ${error.message}`);
  console.error('Check Docker Compose health, original initialization password, and database authentication settings.');
  process.exitCode = 1;
}
