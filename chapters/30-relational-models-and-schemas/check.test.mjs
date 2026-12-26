import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const here = fileURLToPath(new URL('.', import.meta.url));
const chapter = '30-relational-models-and-schemas';
const dbChapter = '29-postgresql-in-a-disposable-local-environment';

function sandbox(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ch30-check-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const work = join(root, 'chapters', chapter);
  const database = join(root, 'chapters', dbChapter);
  const bin = join(root, 'bin');
  mkdirSync(work, { recursive: true });
  mkdirSync(database, { recursive: true });
  mkdirSync(bin, { recursive: true });
  for (const file of ['check.mjs', 'assertions.sql']) cpSync(join(here, file), join(work, file));
  writeFileSync(join(database, 'compose.yaml'), 'services:\n  db:\n    image: postgres:18\n');
  writeFileSync(join(work, 'solution.sql'), 'CREATE TABLE desk_ch30_lab.users (user_id integer PRIMARY KEY);\n');
  writeFileSync(join(work, 'unsafe-no-foreign-key.sql'), 'CREATE TABLE desk_ch30_lab.tickets (owner_id integer NOT NULL);\n');
  const trace = join(root, 'record.json');
  const fake = join(bin, 'docker');
  writeFileSync(fake, `#!${process.execPath}\nimport { writeFileSync } from 'node:fs';\nlet input = '';\nfor await (const chunk of process.stdin) input += chunk;\nwriteFileSync(process.env.FAKE_RECORD, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd(), input }));\nprocess.stdout.write(process.env.FAKE_STDOUT ?? 'CH30_SETUP_CONFIRMED\\nCH30_ASSERTIONS_PASSED\\nCH30_CLEANUP_CONFIRMED\\n');\nprocess.stderr.write(process.env.FAKE_STDERR ?? '');\nprocess.exit(Number(process.env.FAKE_EXIT ?? '0'));\n`, { mode: 0o755 });
  return {
    work, database, trace, fake,
    run(args = ['solution.sql'], extra = {}) {
      return spawnSync(process.execPath, [join(work, 'check.mjs'), ...args], {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_RECORD: trace,
          DESK_PG_PASSWORD: 'throwaway-only', COMPOSE_PROJECT_NAME: 'wrong-project',
          COMPOSE_FILE: '/not-the-lab.yaml', DESK_PG_PROJECT_NAME: '', ...extra,
        },
      });
    },
  };
}

test('success consumes the complete SQL script and pins the Compose project', t => {
  const s = sandbox(t);
  const result = s.run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^PASS:/);
  const { argv, cwd, input } = JSON.parse(readFileSync(s.trace, 'utf8'));
  assert.deepEqual(argv, [
    'compose', '--file', join(s.database, 'compose.yaml'), '--project-name', dbChapter,
    'exec', '-T', 'db', 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1',
    '-U', 'desk_local', '-d', 'support_desk', '-f', '-',
  ]);
  assert.equal(cwd, s.database);
  assert.match(input, /^BEGIN;/);
  assert.match(input, /SELECT 'CH30_SETUP_CONFIRMED';/);
  assert.match(input, /CREATE SCHEMA desk_ch30_lab;[\s\S]+CREATE TABLE desk_ch30_lab\.users/);
  assert.match(input, /DO \$ch30_assert\$/);
  assert.match(input, /WHEN foreign_key_violation THEN/);
  assert.match(input, /a\.atttypid = expected\.type_oid/);
  assert.match(input, /'integer'::regtype/);
  assert.match(input, /'text'::regtype/);
  assert.match(input, /WHEN unique_violation THEN/);
  assert.match(input, /SELECT 'CH30_ASSERTIONS_PASSED';\nROLLBACK;\nDO \$ch30_cleanup\$/);
  assert.match(input, /to_regnamespace\('desk_ch30_lab'\) IS NOT NULL/);
  assert.match(input, /SELECT 'CH30_CLEANUP_CONFIRMED';\n$/);
});

test('the checker accepts an explicit disposable database project name', t => {
  const s = sandbox(t);
  const result = s.run(undefined, { DESK_PG_PROJECT_NAME: 'disposable-course-db' });
  assert.equal(result.status, 0, result.stderr);
  const { argv } = JSON.parse(readFileSync(s.trace, 'utf8'));
  assert.equal(argv[argv.indexOf('--project-name') + 1], 'disposable-course-db');
});

test('SQL failure is nonzero and subprocess output is withheld', t => {
  const s = sandbox(t);
  const result = s.run(['unsafe-no-foreign-key.sql'], { FAKE_EXIT: '3', FAKE_STDERR: 'very-sensitive-sql-diagnostic' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /PostgreSQL rejected the answer or a lab assertion/);
  assert.doesNotMatch(result.stderr, /very-sensitive/);
  assert.doesNotMatch(result.stdout, /PASS/);
});

test('Docker exit zero is rejected without all three ordered verification markers', async t => {
  for (const output of [
    'just some sample rows\n',
    'CH30_SETUP_CONFIRMED\nCH30_ASSERTIONS_PASSED\n',
    'CH30_SETUP_CONFIRMED\nCH30_CLEANUP_CONFIRMED\n',
    'CH30_SETUP_CONFIRMED\nCH30_CLEANUP_CONFIRMED\nCH30_ASSERTIONS_PASSED\n',
    'CH30_ASSERTIONS_PASSED\nCH30_CLEANUP_CONFIRMED\n',
  ]) {
    await t.test(JSON.stringify(output), t => {
      const s = sandbox(t);
      const result = s.run([], { FAKE_STDOUT: output });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /verification marker was missing or out of order/);
      assert.doesNotMatch(result.stdout, /PASS/);
    });
  }
});

test('invalid files and arguments are rejected before invoking Docker', async t => {
  for (const variant of ['missing', 'empty', 'symlink', 'oversize', 'traversal', 'extra']) {
    await t.test(variant, t => {
      const s = sandbox(t);
      let args = [`${variant}.sql`];
      if (variant === 'empty') writeFileSync(join(s.work, 'empty.sql'), '');
      if (variant === 'symlink') symlinkSync(join(s.work, 'solution.sql'), join(s.work, 'symlink.sql'));
      if (variant === 'oversize') writeFileSync(join(s.work, 'oversize.sql'), 'x'.repeat(65537));
      if (variant === 'traversal') args = ['../solution.sql'];
      if (variant === 'extra') args = ['solution.sql', 'extra'];
      const result = s.run(args);
      assert.equal(result.status, 2, result.stderr);
      assert.equal(existsSync(s.trace), false);
    });
  }
});

test('transaction control and psql backslash commands are rejected early', async t => {
  for (const input of ['COMMIT;', 'BEGIN;', 'ROLLBACK;', '\\q\n', 'CREATE TABLE x (y int);\n\\! echo bad']) {
    await t.test(JSON.stringify(input), t => {
      const s = sandbox(t);
      writeFileSync(join(s.work, 'candidate.sql'), input);
      const result = s.run(['candidate.sql']);
      assert.equal(result.status, 2, result.stderr);
      assert.equal(existsSync(s.trace), false);
    });
  }
});

test('a failure before the answer or a lost connection is a setup problem', t => {
  const s = sandbox(t);
  for (const extra of [
    { FAKE_EXIT: '1', FAKE_STDOUT: '' },
    { FAKE_EXIT: '3', FAKE_STDOUT: '' },
    { FAKE_EXIT: '2', FAKE_STDOUT: 'CH30_SETUP_CONFIRMED\n' },
  ]) {
    const result = s.run([], { ...extra, FAKE_STDERR: 'very-sensitive-sql-diagnostic' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^SETUP:/);
    assert.doesNotMatch(result.stderr, /very-sensitive/);
    assert.doesNotMatch(result.stdout, /PASS/);
  }
});

test('a missing Docker executable is not reported as a SQL rejection or success', t => {
  const s = sandbox(t);
  rmSync(s.fake);
  const result = s.run([], { PATH: join(s.work, '..', '..', 'bin') });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^SETUP: Docker execution failed/);
  assert.doesNotMatch(result.stdout, /PASS/);
});
