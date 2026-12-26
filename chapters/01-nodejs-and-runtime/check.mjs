import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const metadata = {
  runtime: 'node',
  nodeVersion: process.version,
  v8Version: process.versions.v8,
  documentType: 'undefined',
  fetchType: 'function',
};

const cases = [
  [fileURLToPath(new URL('./example.mjs', import.meta.url)), {
    doubled: [20, 40, 60],
    ...metadata,
  }],
  [process.argv[2] ?? fileURLToPath(new URL('./solution.mjs', import.meta.url)), {
    service: 'support-desk',
    ticketCount: 3,
    titles: ['CANNOT SIGN IN', 'INVOICE MISSING', 'CHANGE EMAIL'],
    ...metadata,
  }],
];

for (const [file, expected] of cases) {
  const result = spawnSync(process.execPath, [file], {
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${file} failed: ${result.stderr}`);
  assert.equal(result.stderr, '', `${file} wrote unexpected error output`);
  assert.deepEqual(JSON.parse(result.stdout), expected, `${file}: report mismatch`);
}

console.log('PASS: example and lab report');
