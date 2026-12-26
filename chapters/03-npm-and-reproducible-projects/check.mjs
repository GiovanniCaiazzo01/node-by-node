import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = dirname(fileURLToPath(import.meta.url));
const candidate = resolve(source, process.argv[2] ?? 'solution.mjs');
const work = mkdtempSync(join(tmpdir(), 'node-by-node-ch03-'));
const expectedExample = '#17 [open] Password reset';
const expectedLab = '#18 [resolved] Cannot log in';
const safePath = process.env.PATH?.split(delimiter).filter(part => !part.includes('node_modules/.bin')).join(delimiter);
const options = { cwd: work, encoding: 'utf8', timeout: 30_000, env: { ...process.env, PATH: safePath } };

function npm(...args) {
  return execFileSync('npm', args, options).trim();
}

function node(file) {
  return execFileSync(process.execPath, [file], options).trim();
}

try {
  for (const name of ['package.json', 'package-lock.json', 'example.mjs']) {
    cpSync(join(source, name), join(work, name));
  }
  cpSync(join(source, 'packages'), join(work, 'packages'), { recursive: true });
  cpSync(candidate, join(work, 'lab-answer.mjs'));

  // This lesson's two file: packages can be installed without the registry.
  npm('ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund');
  assert.equal(node('example.mjs'), expectedExample);
  assert.equal(npm('run', 'start', '--silent'), expectedExample);
  assert.equal(node('lab-answer.mjs'), expectedLab);
  assert.equal(npm('run', 'inspect', '--silent'), 'Ticket inspector: development command available');

  // An install without devDependencies still runs the example.
  npm('ci', '--omit=dev', '--offline', '--ignore-scripts', '--no-audit', '--no-fund');
  assert.equal(node('example.mjs'), expectedExample);
  assert.equal(existsSync(join(work, 'node_modules/.bin/ticket-inspect')), false);
  const missingTool = spawnSync('npm', ['run', 'inspect', '--silent'], options);
  assert.notEqual(missingTool.status, 0, 'Development command unexpectedly ran after --omit=dev');

  // A new manifest dependency without a matching lock entry must be rejected.
  const originalLock = readFileSync(join(work, 'package-lock.json'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(work, 'package.json'), 'utf8'));
  manifest.dependencies['unlocked-ticket-label'] = 'file:./packages/ticket-label';
  writeFileSync(join(work, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const mismatch = spawnSync('npm', ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], options);
  assert.notEqual(mismatch.status, 0, 'Out-of-sync lockfile was accepted');
  assert.match(`${mismatch.stdout}\n${mismatch.stderr}`, /Missing: unlocked-ticket-label|not in sync/i);
  assert.equal(readFileSync(join(work, 'package-lock.json'), 'utf8'), originalLock);

  console.log('PASS: npm scripts, dependency scopes, clean install and lockfile rejection');
} finally {
  rmSync(work, { recursive: true, force: true });
}
