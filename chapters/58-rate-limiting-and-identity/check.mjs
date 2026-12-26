import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createMemoryCounter } from './limiter.mjs';

async function run(candidatePath) {
  const { evaluateRequest } = await import(pathToFileURL(candidatePath).href);
  if (typeof evaluateRequest !== 'function') throw new Error('Missing evaluateRequest export');
  let now = 0;
  const counter = createMemoryCounter(() => now);
  const request = (values) => evaluateRequest({ counter, remoteAddress: '192.0.2.10', ...values });
  for (let i = 0; i < 3; i += 1) {
    const answer = await request({ headers: { 'x-forwarded-for': `198.51.100.${i + 1}` } });
    if (answer.status !== 200) throw new Error('First three requests should be allowed');
  }
  const blocked = await request({ headers: { 'x-forwarded-for': '198.51.100.201' } });
  if (blocked.status !== 429 || blocked.retryAfter !== 20) {
    throw new Error('Forged X-Forwarded-For must not bypass the socket identity limit');
  }
  if ((await request({ remoteAddress: '192.0.2.11' })).status !== 200) {
    throw new Error('Another socket identity must have a separate budget');
  }
  const signedIn = await request({ userId: 7 });
  if (signedIn.status !== 200) throw new Error('A verified user gets an independent budget');
  for (let i = 0; i < 2; i += 1) await request({ userId: 7, remoteAddress: `192.0.2.${30 + i}` });
  if ((await request({ userId: 7, remoteAddress: '192.0.2.40' })).status !== 429) {
    throw new Error('Verified identity must stay stable across client IP changes');
  }
  now += 20_000;
  if ((await request({})).status !== 200) throw new Error('The fixed window must expire');
  let failed = false;
  try { await request({ userId: 'admin' }); } catch (error) { failed = error instanceof TypeError; }
  if (!failed) throw new Error('Never accept an unverified caller-supplied user ID');
  console.log('PASS: socket identity, verified session, spoof denial and window reset');
}

const candidate = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]*\.mjs$/.test(candidate) || candidate === 'check.mjs') {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exit(2);
}
const candidatePath = resolve(import.meta.dirname, candidate);
const answerFile = await stat(candidatePath).catch(() => null);
if (!answerFile?.isFile()) {
  console.error('SETUP: provide an existing .mjs answer file in this chapter');
  process.exit(2);
}

run(candidatePath).catch((error) => {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
});
