export class OverloadedError extends Error {
  constructor() {
    super('Too many requests are waiting for database work');
    this.name = 'OverloadedError';
  }
}

// Bound both work already in flight and work waiting for an application slot.
export function createAdmission({ maxActive, maxWaiting }) {
  if (!Number.isSafeInteger(maxActive) || maxActive < 1 ||
      !Number.isSafeInteger(maxWaiting) || maxWaiting < 0) {
    throw new RangeError('maxActive must be positive and maxWaiting nonnegative integers');
  }

  let active = 0;
  const queue = [];

  return {
    stats() {
      return { active, waiting: queue.length };
    },

    async run(work) {
      if (typeof work !== 'function') throw new TypeError('work must be a function');

      if (active < maxActive && queue.length === 0) {
        active++;
      } else {
        if (queue.length >= maxWaiting) throw new OverloadedError();
        // A departing task passes its slot directly to the first waiter.
        await new Promise((resolve) => queue.push(resolve));
      }

      try {
        return await work();
      } finally {
        const next = queue.shift();
        if (next) next();
        else active--;
      }
    },
  };
}
