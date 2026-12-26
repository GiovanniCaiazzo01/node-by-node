import { performance } from 'node:perf_hooks';

export class DependencyWorkError extends Error {
  constructor(cause, { queueMs, serviceMs }) {
    super(`Dependency work failed: ${cause?.message ?? String(cause)}`, { cause });
    this.name = 'DependencyWorkError';
    this.queueMs = queueMs;
    this.serviceMs = serviceMs;
  }
}

export class OverloadedError extends Error {
  constructor() {
    super('Dependency admission queue is full');
    this.name = 'OverloadedError';
  }
}

// A teaching gate, not a substitute for a driver's connection pool.
export function createGate({ maxActive, maxQueued, now = () => performance.now() }) {
  if (!Number.isSafeInteger(maxActive) || maxActive < 1 ||
      !Number.isSafeInteger(maxQueued) || maxQueued < 0 ||
      typeof now !== 'function') {
    throw new TypeError('Expected positive maxActive, nonnegative maxQueued and a clock');
  }
  let active = 0;
  let peakActive = 0;
  const waiting = [];

  function start(job) {
    active++;
    peakActive = Math.max(peakActive, active);
    const started = now();
    (async () => {
      try {
        const value = await job.work();
        const ended = now();
        job.resolve({ value, queueMs: started - job.enqueued,
          serviceMs: ended - started, totalMs: ended - job.enqueued });
      } catch (error) {
        job.reject(new DependencyWorkError(error, {
          queueMs: started - job.enqueued, serviceMs: now() - started,
        }));
      } finally {
        active--;
        if (waiting.length > 0) start(waiting.shift());
      }
    })();
  }

  function run(work) {
    if (typeof work !== 'function') throw new TypeError('work must be a function');
    const enqueued = now();
    if (active >= maxActive && waiting.length >= maxQueued) {
      return Promise.reject(new OverloadedError());
    }
    return new Promise((resolve, reject) => {
      const job = { enqueued, work, resolve, reject };
      if (active < maxActive) start(job);
      else waiting.push(job);
    });
  }

  return { run, snapshot: () => ({ active, waiting: waiting.length, peakActive }) };
}
