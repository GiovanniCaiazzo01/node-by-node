// Run every chapter's local tests and lab checkers. No database, Redis or cloud account is needed.
// Usage: node scripts/test-offline.mjs [chapter numbers...]
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const wanted = new Set(process.argv.slice(2).map((n) => n.padStart(2, '0')));
const chapters = readdirSync('chapters').sort().filter((name) => !wanted.size || wanted.has(name.slice(0, 2)));
if (!chapters.length) throw new Error('No matching chapters');

// These tests or checkers need a live service. scripts/test-live.sh covers the database ones.
const LIVE_TESTS = new Set(['postgres.test.mjs']);
// These chapters measure real time, so they run last and one at a time.
const TIMED = new Set(['67', '68', '69', '72', '73', '74', '75', '80', '84', '87']);
// These checkers accept a bare filename only.
const BARE_FILENAMES = new Set(['62', '71']);
const LIVE_CHECKERS = new Set(['29', '30', '39', '47', '48', '49', '56']);

function run(command, args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', (error) => { output += error; });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, output }); });
  });
}

async function testChapter(name) {
  const dir = join('chapters', name);
  const id = name.slice(0, 2);
  const files = readdirSync(dir);
  const steps = [];
  const add = (label, command, args, expected = 0, cwd = dir) => steps.push({ label, command, args, expected, cwd });

  for (const project of [dir, join(dir, 'typescript'), join(dir, 'otel')]) {
    if (!existsSync(join(project, 'package-lock.json'))) continue;
    add('npm ci', 'npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], 0, project);
    if (project !== dir) add('npm test', 'npm', ['test'], 0, project);
  }
  const tests = files.filter((file) => /\.test\.m?js$/.test(file) && !LIVE_TESTS.has(file));
  if (tests.length) add('tests', 'node', ['--test', ...tests]);
  const scripts = files.includes('package.json') ? JSON.parse(readFileSync(join(dir, 'package.json'))).scripts ?? {} : {};
  if (!tests.length && scripts.test && !LIVE_CHECKERS.has(id)) add('npm test', 'npm', ['test']);

  if (id === '01') add('checker', 'node', ['check.mjs']);
  const solution = files.find((file) => /^solution\.m?js$/.test(file));
  if (files.includes('check.mjs') && solution && Number(id) > 1 && !LIVE_CHECKERS.has(id)) {
    const prefix = BARE_FILENAMES.has(id) ? '' : './';
    add('lab solution', 'node', ['check.mjs', prefix + solution]);
    // A checker that accepts the unfinished starter teaches nothing.
    if (files.includes('starter.mjs')) add('unfinished starter is rejected', 'node', ['check.mjs', `${prefix}starter.mjs`], 1);
  }

  for (const step of steps) {
    const { code, output } = await run(step.command, step.args, step.cwd);
    if (code !== step.expected) return { name, failed: `${step.label}: exit ${code}, expected ${step.expected}\n${output.slice(-3000)}` };
  }
  return { name, count: steps.length };
}

const results = [];
async function runAll(names, parallel) {
  const queue = [...names];
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const result = await testChapter(queue.shift());
      results.push(result);
      if (result.failed) console.error(`FAIL ${result.name}\n${result.failed}`);
      else if (result.count) console.log(`ok   ${result.name} (${result.count} steps)`);
      else console.log(`none ${result.name}: needs a live service`);
    }
  }));
}
const isTimed = (name) => TIMED.has(name.slice(0, 2));
await runAll(chapters.filter((name) => !isTimed(name)), Math.min(4, availableParallelism()));
await runAll(chapters.filter(isTimed), 1);
const failed = results.filter((result) => result.failed);
console.log(`\n${results.filter((r) => r.count).length} chapters passed, ${failed.length} failed, ${results.filter((r) => r.count === 0).length} without local checks`);
process.exitCode = failed.length ? 1 : 0;
