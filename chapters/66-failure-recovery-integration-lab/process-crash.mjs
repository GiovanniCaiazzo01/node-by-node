import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createMemoryDatabase, relayPending } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createWriter } from '../62-the-dual-write-problem-and-outbox/solution.mjs';
import { createQueueFixture, createSenderFixture } from './fixture.mjs';

const childFile = fileURLToPath(new URL('./process-worker.mjs', import.meta.url));

// The parent stays alive and retains the queue and receipt maps while a real
// child process dies and is replaced. A parent crash would lose both maps.
export async function runWorkerOnce(queue, sender, { crashAfterEffect = false } = {}) {
  const job = queue.first();
  if (!job) return { attempted: false };
  const child = fork(childFile, [], {
    execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  return await new Promise((resolve, reject) => {
    let settled = false;
    let acknowledged = false;
    let failure = null;
    const timeout = setTimeout(() => child.kill('SIGKILL'), 3000);
    function finish(error, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(result);
    }
    child.on('message', (message) => {
      if (message?.type === 'send') {
        Promise.resolve().then(() => sender.send(message.change, { idempotencyKey: message.idempotencyKey }))
          .then(() => {
            if (child.connected) child.send({ type: 'send-result', id: message.id, ok: true });
          }, () => {
            if (child.connected) child.send({ type: 'send-result', id: message.id, ok: false });
          });
      } else if (message?.type === 'complete') {
        if (acknowledged || message.eventId !== job.id) {
          failure = 'unexpected acknowledgement';
        } else {
          // Acknowledgement can fail after a successful sender effect. Keep the
          // local job pending and report the failure rather than crashing the parent.
          try {
            queue.ack(job.id);
            acknowledged = true;
          } catch {
            failure = 'queue acknowledgement failed';
          }
        }
      } else if (message?.type === 'failed') {
        failure = message.detail;
      }
    });
    child.once('error', error => finish(error));
    child.once('close', (code, signal) => {
      if (signal === 'SIGKILL') return finish(new Error('worker timed out'));
      finish(null, { attempted: true, exitCode: code, signal, acknowledged, failure });
    });
    child.send({ type: 'work', job, crashAfterEffect }, error => {
      if (error) finish(error);
    });
  });
}

export async function runProcessCrashDemo() {
  const db = createMemoryDatabase();
  const eventId = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'resolved' });
  const queue = createQueueFixture();
  const sender = createSenderFixture();
  await relayPending(db, (name, data, options) => queue.add(name, data, options));
  const crashed = await runWorkerOnce(queue, sender, { crashAfterEffect: true });
  const afterCrash = { pending: queue.pending(), deliveries: sender.deliveries().length, attempts: sender.attempts() };
  const recovered = await runWorkerOnce(queue, sender);
  const afterRecovery = { pending: queue.pending(), deliveries: sender.deliveries().length, attempts: sender.attempts() };

  assert.equal(db.readTicket(12).status, 'resolved');
  assert.deepEqual(crashed, { attempted: true, exitCode: 77, signal: null, acknowledged: false, failure: null });
  assert.deepEqual(afterCrash, { pending: [eventId], deliveries: 1, attempts: 1 });
  assert.deepEqual(recovered, { attempted: true, exitCode: 0, signal: null, acknowledged: true, failure: null });
  assert.deepEqual(afterRecovery, { pending: [], deliveries: 1, attempts: 2 });
  return { eventId, crashed, recovered, afterCrash, afterRecovery };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runProcessCrashDemo();
    console.log(`child exited ${result.crashed.exitCode}: pending=${result.afterCrash.pending.length}, deliveries=${result.afterCrash.deliveries}`);
    console.log(`replacement exited ${result.recovered.exitCode}: pending=${result.afterRecovery.pending.length}, deliveries=${result.afterRecovery.deliveries}, send attempts=${result.afterRecovery.attempts}`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
