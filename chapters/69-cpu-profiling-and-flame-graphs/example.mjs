import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { topSelfFrames } from './solution.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'node-by-node-ch69-'));
try {
  for (const mode of ['repeated', 'once']) {
    const profileDir = join(directory, mode);
    mkdirSync(profileDir);
    const result = spawnSync(process.execPath, [
      '--cpu-prof', `--cpu-prof-dir=${profileDir}`, '--cpu-prof-name=ticket.cpuprofile',
      join(here, 'workload.mjs'), mode,
    ], { cwd: here, timeout: 30_000, encoding: 'utf8', maxBuffer: 200_000 });
    if (result.error || result.status !== 0) throw new Error(`profiling ${mode} failed: ${result.error?.message ?? result.stderr?.slice(0, 150)}`);
    const files = readdirSync(profileDir).filter((name) => name.endsWith('.cpuprofile'));
    if (files.length !== 1) throw new Error(`expected one CPU profile for ${mode}`);
    const profile = JSON.parse(readFileSync(join(profileDir, files[0]), 'utf8'));
    const { sampleCount, frames } = topSelfFrames(profile, 5);
    if (sampleCount < 1) throw new Error('profiler produced no samples');
    console.log(result.stdout.trim());
    console.log(`profile ${mode}: ${sampleCount} CPU samples`);
    for (const f of frames) console.log(`  ${f.file}:${f.functionName} — ${f.samples} self samples (${f.percent}%)`);
  }
  console.log('Profiles were temporary and have been removed; see README for how to retain one locally.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
