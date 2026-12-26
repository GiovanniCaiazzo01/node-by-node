import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

const DEADLINE_MS = 3000; // Demo safety bound, not a production timeout policy.

export async function runCpuWorker(limit) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 100_000) {
    throw new RangeError('limit must be an integer between 2 and 100000');
  }
  const worker = new Worker(new URL('./cpu-worker.mjs', import.meta.url), {
    workerData: { limit }, execArgv: [],
  });
  try {
    return await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => finish(new Error('Worker deadline exceeded')), DEADLINE_MS);
      function finish(error, value) {
        clearTimeout(deadline);
        worker.off('message', onMessage);
        worker.off('error', onError);
        worker.off('exit', onExit);
        if (error) reject(error); else resolve(value);
      }
      function onMessage(data) {
        if (!Number.isSafeInteger(data?.count)) finish(new Error('Invalid Worker reply'));
        else finish(null, data.count);
      }
      function onError(error) { finish(error); }
      function onExit(code) { finish(new Error(`Worker exited before reply (${code})`)); }
      worker.once('message', onMessage);
      worker.once('error', onError);
      worker.once('exit', onExit);
    });
  } finally {
    await worker.terminate(); // Cleanup is requested; not an external side-effect rollback.
  }
}

export function startReplica() {
  return fork(new URL('./replica-child.mjs', import.meta.url), [], {
    execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
}

export function requestReplica(child) {
  if (!child.connected) return Promise.reject(new Error('Replica IPC is disconnected'));
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const deadline = setTimeout(() => finish(new Error('Replica deadline exceeded')), DEADLINE_MS);
    function finish(error, value) {
      clearTimeout(deadline);
      child.off('message', onMessage);
      child.off('error', onError);
      child.off('exit', onExit);
      child.off('disconnect', onDisconnect);
      if (error) reject(error); else resolve(value);
    }
    function onMessage(message) {
      if (message?.id !== id) return;
      if (message.kind !== 'ticket.result' || !Number.isSafeInteger(message.handled) || !Number.isSafeInteger(message.pid)) {
        finish(new Error('Invalid replica reply'));
      } else finish(null, { handled: message.handled, pid: message.pid });
    }
    function onError(error) { finish(error); }
    function onExit() { finish(new Error('Replica exited before reply')); }
    function onDisconnect() { finish(new Error('Replica disconnected before reply')); }
    child.on('message', onMessage);
    child.once('error', onError);
    child.once('exit', onExit);
    child.once('disconnect', onDisconnect);
    child.send({ kind: 'ticket.view', id }, error => { if (error) finish(error); });
  });
}

export async function stopReplica(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  if (child.connected) child.disconnect();
  let deadline;
  try {
    await Promise.race([
      exited,
      new Promise((_, reject) => {
        deadline = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error('Replica did not exit promptly; termination requested'));
        }, DEADLINE_MS);
      }),
    ]);
  } finally { clearTimeout(deadline); }
}
