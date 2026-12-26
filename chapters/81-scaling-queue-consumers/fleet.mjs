import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chooseConsumer } from './capacity.mjs';

const CONSUMER_FILE = fileURLToPath(new URL('./consumer.mjs', import.meta.url));

async function stopChildren(children) {
  await Promise.all(children.map(child => new Promise(resolve => {
    if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return resolve();
    const timeout = setTimeout(() => child.kill('SIGKILL'), 1_000);
    child.once('exit', () => { clearTimeout(timeout); resolve(); });
    if (child.connected) child.send({ type: 'stop' });
    else child.kill('SIGTERM');
  })));
}

// Fixed-size fixture, not a general-purpose durable queue implementation.
export async function runFleet({ jobs = 8, delayMs = 50 } = {}) {
  if (!Number.isSafeInteger(jobs) || jobs < 1 || jobs > 32 ||
      !Number.isSafeInteger(delayMs) || delayMs < 1 || delayMs > 1_000) {
    throw new RangeError('invalid demonstration size');
  }
  const localLimit = 2;
  const globalLimit = 3;
  const children = [];
  let settled = false;
  try {
    // Each child really has its own PID and event loop.
    for (let index = 0; index < 2; index++) {
      const child = fork(CONSUMER_FILE, [], {
        stdio: ['ignore', 'ignore', 'ignore', 'ipc']
      });
      children.push(child);
    }
    await Promise.all(children.map(child => new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('consumer did not start')), 3_000);
      function finish(error) {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      }
      child.once('message', msg => {
        if (msg?.type !== 'ready' || msg.pid !== child.pid) finish(new Error('invalid ready message'));
        else finish();
      });
      child.once('error', finish);
      child.once('exit', () => finish(new Error('consumer exited before ready')));
    })));

    const active = [0, 0];
    const peakByConsumer = [0, 0];
    const pending = new Map();
    const observedPids = new Set();
    let nextId = 1;
    let completed = 0;
    let peakActive = 0;

    const result = await new Promise((resolve, reject) => {
      // Three concurrent timer-backed jobs per wave. A fixed five-second
      // watchdog would reject valid larger batches before they could finish.
      // The extra three seconds are scheduling slack, not a service SLO.
      const waves = Math.ceil(jobs / globalLimit);
      const watchdogMs = Math.max(5_000, waves * delayMs + 3_000);
      const deadline = setTimeout(() => reject(new Error('consumers exceeded demonstration deadline')), watchdogMs);
      const rejectOnce = error => { clearTimeout(deadline); reject(error); };
      const pump = () => {
        while (nextId <= jobs) {
          const chosen = chooseConsumer({ active, localLimit, globalLimit });
          if (chosen === null) break;
          const id = nextId++;
          pending.set(id, chosen);
          active[chosen]++;
          peakByConsumer[chosen] = Math.max(peakByConsumer[chosen], active[chosen]);
          peakActive = Math.max(peakActive, active[0] + active[1]);
          children[chosen].send({ type: 'job', id, delayMs });
        }
      };
      children.forEach((child, index) => {
        child.on('message', msg => {
          if (msg?.type !== 'done' || !Number.isSafeInteger(msg.id) ||
              pending.get(msg.id) !== index || msg.pid !== child.pid) {
            rejectOnce(new Error('unexpected or duplicate consumer acknowledgement'));
            return;
          }
          pending.delete(msg.id);
          observedPids.add(msg.pid);
          active[index]--;
          completed++;
          if (completed === jobs) {
            clearTimeout(deadline);
            resolve({ completed, peakActive, peakByConsumer, consumerPids: [...observedPids] });
          } else pump();
        });
        child.once('exit', () => {
          if (!settled) rejectOnce(new Error('consumer exited with outstanding work'));
        });
        child.once('error', rejectOnce);
      });
      pump();
    });
    settled = true;
    return result;
  } finally {
    settled = true;
    await stopChildren(children);
  }
}
