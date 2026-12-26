import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const compiler = process.env.TSC_BIN || resolve(directory, 'node_modules/.bin/tsc');

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: directory,
    encoding: 'utf8',
    timeout: 20_000,
    maxBuffer: 256 * 1024,
  });
  assert.ifError(result.error);
  return result;
}

function expectSuccess(command, args) {
  const result = run(command, args);
  assert.equal(result.status, 0, `${command} ${args.join(' ')} failed:\n${result.stderr}${result.stdout}`);
  return result;
}

function expectOutput(script, expected) {
  const result = expectSuccess(process.execPath, [script]);
  assert.equal(result.stdout, expected);
}

rmSync(join(directory, 'dist'), { recursive: true, force: true });
expectSuccess(compiler, ['--noEmit', '-p', 'tsconfig.json']);
expectSuccess(compiler, ['-p', 'tsconfig.json']);
expectOutput('dist/example.js', '#27 [open] Password reset\nNeeds attention: true\n');
expectOutput('dist/solution.js', '#28 [resolved] Email notifications\nNeeds attention: false\n');
expectOutput('dist/unsafe.js', '#41 [waiting] Email delivery stalled\nNeeds attention: false\n');

const emitted = readFileSync(join(directory, 'dist/example.js'), 'utf8');
assert.match(emitted, /from '\.\/ticket\.js'/);
assert.doesNotMatch(emitted, /import type/);

for (const [fixture, code] of [
  ['fixtures/wrong-status.ts', 'TS2322'],
  ['fixtures/missing-extension.ts', 'TS2835'],
]) {
  const result = run(compiler, [
    '--ignoreConfig', '--noEmit', '--strict', '--target', 'ES2022',
    '--module', 'NodeNext', '--moduleResolution', 'NodeNext',
    '--verbatimModuleSyntax', fixture,
  ]);
  assert.notEqual(result.status, 0, `Expected ${fixture} to fail type checking`);
  assert.match(result.stdout + result.stderr, new RegExp(code));
}

console.log('PASS: type check, ESM build, runtime output, invalid types and imports');
