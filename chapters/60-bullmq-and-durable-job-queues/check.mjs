import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const candidate = process.argv[2];
if (process.argv.length !== 3 || !candidate.endsWith('.mjs')) {
  console.error('Usage: node check.mjs candidate.mjs');
  process.exitCode = 2;
} else {
  try {
    const file = resolve(candidate);
    const base = fileURLToPath(new URL('.', import.meta.url));
    if (!file.startsWith(base)) throw new Error('candidate must be inside this lab directory');
    const { createTicketJob } = await import(pathToFileURL(file).href);
    assert.equal(typeof createTicketJob, 'function', 'export createTicketJob(queue)');
    const calls = [];
    const receipt = { id: 'job-1' };
    const add = async (...args) => { calls.push(args); return receipt; };
    const enqueue = createTicketJob({ add });
    const valid = { ownerId: 7, ticketId: 12, status: 'resolved' };
    const result = await enqueue({ ...valid, internalNote: 'private', token: 'secret' });
    assert.equal(calls.length, 1, 'one job must be enqueued');
    const [name, data, options] = calls[0];
    assert.equal(name, 'ticket-status-email', 'incorrect job name');
    assert.deepEqual({ ...data }, valid, 'job data must contain only the three permitted fields');
    assert.equal(options?.attempts, 3, 'use three attempts');
    assert.equal(options?.backoff?.type, 'fixed', 'use fixed backoff');
    assert.equal(options?.backoff?.delay, 2000, 'wait 2000 ms between retries');
    assert.equal(result, receipt, 'return the result from queue.add');
    for (const [label, changes] of [
      ['zero owner ID', { ownerId: 0 }], ['fractional owner ID', { ownerId: 7.5 }],
      ['zero ticket ID', { ticketId: 0 }], ['unsafe ticket ID', { ticketId: Number.MAX_SAFE_INTEGER + 1 }],
      ['unknown status', { status: 'oops' }],
    ]) {
      await assert.rejects(async () => enqueue({ ...valid, ...changes }), undefined, `reject ${label}`);
      assert.equal(calls.length, 1, `${label} must not reach the queue`);
    }
    const failure = new Error('Redis offline');
    const rejecting = createTicketJob({ add: async () => { throw failure; } });
    await assert.rejects(() => rejecting(valid), error => error === failure, 'propagate the original queue error');
    console.log('PASS: minimal job data, validated input, retry options and enqueue failures');
  } catch (error) { console.error(`FAIL: ${error.message}`); process.exitCode = 1; }
}
