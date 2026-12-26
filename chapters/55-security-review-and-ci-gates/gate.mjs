import { spawnSync } from 'node:child_process';

// Local, dependency-free gate; it does not replace dependency or live HTTP checks.
for (const args of [
  ['--test', 'security.test.mjs'],
  ['check.mjs'],
]) {
  console.log(`\n$ node ${args.join(' ')}`);
  const result = spawnSync(process.execPath, args, { cwd: import.meta.dirname, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(`Gate stopped: ${result.error?.message ?? `exit ${result.status ?? 'unknown'}`}`);
    process.exitCode = 1;
    break;
  }
}
if (!process.exitCode) console.log('\nPASS: offline security gate');
