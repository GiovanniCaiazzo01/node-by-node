import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatTicket, needsAttention } from './ticket.js';

const chapterDir = dirname(fileURLToPath(import.meta.url));

function runNode(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: chapterDir,
    encoding: 'utf8',
    timeout: 5_000,
    maxBuffer: 256 * 1024,
  });
  assert.ifError(result.error);
  return result;
}

function expectOutput(path, expected) {
  const run = runNode([path]);
  assert.equal(run.status, 0, `${path} failed:\n${run.stderr}`);
  assert.equal(run.stdout, expected, `unexpected output from ${path}`);
}

assert.equal(formatTicket({ id: 23, status: 'open', title: 'Cannot print' }), '#23 [open] Cannot print');
assert.equal(needsAttention({ status: 'open' }), true);
assert.equal(needsAttention({ status: 'resolved' }), false);

expectOutput('./example.js', '#17 [open] Password reset — needs triage\nNeeds attention: true\n');
expectOutput('./solution.js', '#18 [resolved] Cannot log in — already handled\nNeeds attention: false\n');

if (process.argv[2]) {
  // Only run files that you wrote or explicitly trust.
  expectOutput(resolve(process.argv[2]), '#18 [resolved] Cannot log in — already handled\nNeeds attention: false\n');
}

const extensionFailure = runNode(['--input-type=module', '--eval', "import './ticket';"]);
assert.notEqual(extensionFailure.status, 0, 'missing .js extension unexpectedly succeeded');
assert.match(extensionFailure.stderr, /ERR_MODULE_NOT_FOUND/);

const namedCommonJSFailure = runNode(['--input-type=module', '--eval', "import { statusNote } from './legacy-status.cjs';"]);
assert.notEqual(namedCommonJSFailure.status, 0, 'named import from the CommonJS function unexpectedly succeeded');
assert.match(namedCommonJSFailure.stderr, /Named export|does not provide an export named/);

console.log('PASS: ESM imports, CommonJS default interop and two deliberate import failures');
