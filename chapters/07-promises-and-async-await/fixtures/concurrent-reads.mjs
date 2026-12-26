// Loaded only in the candidate subprocess. Hold the two fixture reads until both start.
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const expected = new Set(process.argv.slice(2));
const started = new Set();
const bothStarted = Promise.withResolvers();
const readFile = fs.readFile;

fs.readFile = (file, ...options) => {
  const reading = readFile(file, ...options);
  const filename = file instanceof URL ? fileURLToPath(file)
    : typeof file === 'string' ? resolve(file) : file;
  if (!expected.has(filename)) return reading;

  started.add(filename);
  if (started.size === expected.size) bothStarted.resolve();
  return Promise.all([reading, bothStarted.promise]).then(([data]) => data);
};
syncBuiltinESMExports();

process.once('beforeExit', () => {
  if (started.size !== expected.size) {
    console.error('Both ticket reads must start before either can finish');
    process.exitCode = 1;
  }
});
