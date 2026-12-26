import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { validateLimit } from './prime.mjs';

export class OverloadedError extends Error {
  constructor() {
    super('CPU work capacity is full');
    this.name = 'OverloadedError';
  }
}

// One job at a time per Worker; extra jobs wait in a short, bounded queue.
export class CpuPool {
  constructor({ size = 2, maxQueued = 2, workerUrl = new URL('./worker.mjs', import.meta.url), WorkerClass = Worker } = {}) {
    if (!Number.isSafeInteger(size) || size < 1 || size > 4 ||
        !Number.isSafeInteger(maxQueued) || maxQueued < 0 || maxQueued > 16) {
      throw new RangeError('size must be 1..4 and maxQueued must be 0..16');
    }
    this.size = size;
    this.maxQueued = maxQueued;
    this.queue = [];
    this.slots = [];
    this.closed = false;
    this.failure = null;
    this.sequence = 0;
    this.rejected = 0;
    this.peakActive = 0;
    this.completed = 0;
    this.totalQueueWaitMs = 0;
    this.totalWorkerBusyMs = 0;

    try {
      for (let i = 0; i < size; i++) {
        const worker = new WorkerClass(workerUrl);
        const slot = { worker, current: null };
        this.slots.push(slot);
        worker.on('message', (reply) => this.#receive(slot, reply));
        worker.on('messageerror', (error) => this.#break(error));
        worker.on('error', (error) => this.#break(error));
        worker.on('exit', (code) => {
          if (!this.closed && !this.failure) this.#break(new Error('Worker exited unexpectedly (' + code + ')'));
        });
      }
    } catch (error) {
      this.closed = true;
      for (const slot of this.slots) void slot.worker.terminate();
      throw error;
    }
  }

  get stats() {
    return {
      active: this.slots.filter(({ current }) => current !== null).length,
      queued: this.queue.length,
      rejected: this.rejected,
      peakActive: this.peakActive,
      workers: this.slots.length,
      completed: this.completed,
      totalQueueWaitMs: this.totalQueueWaitMs,
      totalWorkerBusyMs: this.totalWorkerBusyMs,
    };
  }

  submit(limit) {
    try { validateLimit(limit); } catch (error) { return Promise.reject(error); }
    if (this.closed || this.failure) return Promise.reject(this.failure ?? new Error('Pool closed'));
    const idle = this.slots.find((slot) => slot.current === null);
    if (!idle && this.queue.length >= this.maxQueued) {
      this.rejected++;
      return Promise.reject(new OverloadedError());
    }
    return new Promise((resolve, reject) => {
      const task = { id: ++this.sequence, limit, resolve, reject, submittedAt: performance.now() };
      if (idle) this.#run(idle, task);
      else this.queue.push(task);
    });
  }

  #run(slot, task) {
    task.startedAt = performance.now();
    slot.current = task;
    this.peakActive = Math.max(this.peakActive, this.stats.active);
    try { slot.worker.postMessage({ id: task.id, limit: task.limit }); }
    catch (error) { this.#break(error); }
  }

  #receive(slot, reply) {
    const task = slot.current;
    if (this.closed || this.failure || !task) return;
    if (!reply || reply.id !== task.id || !Number.isSafeInteger(reply.count) || reply.count < 0) {
      this.#break(new Error('Invalid Worker reply'));
      return;
    }
    slot.current = null;
    this.completed++;
    this.totalQueueWaitMs += task.startedAt - task.submittedAt;
    this.totalWorkerBusyMs += performance.now() - task.startedAt;
    task.resolve(reply.count);
    const next = this.queue.shift();
    if (next) this.#run(slot, next);
  }

  #break(reason) {
    if (this.closed || this.failure) return;
    this.failure = reason instanceof Error ? reason : new Error('Worker failed');
    for (const slot of this.slots) {
      slot.current?.reject(this.failure);
      slot.current = null;
    }
    for (const task of this.queue.splice(0)) task.reject(this.failure);
    for (const slot of this.slots) void slot.worker.terminate();
  }

  async close() {
    if (!this.closed) {
      this.closed = true;
      const reason = new Error('Pool closed');
      for (const slot of this.slots) {
        slot.current?.reject(reason);
        slot.current = null;
      }
      for (const task of this.queue.splice(0)) task.reject(reason);
    }
    await Promise.allSettled(this.slots.map(({ worker }) => worker.terminate()));
  }
}
