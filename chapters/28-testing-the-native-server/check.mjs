import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const suite = process.argv[2] ?? './solution.test.mjs';

function run(label, target) {
  const result = spawnSync(process.execPath, ['--test', suite], {
    cwd: here,
    env: { ...process.env, SERVER_TARGET: target },
    encoding: 'utf8',
    timeout: 15_000,
  });
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result;
}

const real = run('real server', '../27-trust-boundaries-and-http-security/solution.js');
if (real.status !== 0) {
  console.error(real.stdout);
  console.error(real.stderr);
  throw new Error('Tests must pass against the real Chapter 27 server.');
}
console.log('PASS: suite passes against the Chapter 27 server.');

const broken = run('broken fixture', './broken-server.mjs');
if (broken.status === 0) {
  throw new Error('Suite also passes against an intentionally broken server. Add negative assertions.');
}
if (broken.status !== 1) {
  console.error(broken.stdout);
  console.error(broken.stderr);
  throw new Error(`Broken fixture exited unexpectedly (${broken.status}); this is not a verified regression detection.`);
}
console.log('PASS: suite rejects the intentionally broken server.');
console.log('This mutation check detects some weak suites; it does not prove complete test coverage.');
