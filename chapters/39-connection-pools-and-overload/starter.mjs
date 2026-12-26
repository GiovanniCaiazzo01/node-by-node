import { createAdmission } from './admission.mjs';

// The checker supplies a real pg.Pool. Do not construct another pool here.
export function createDispatcher(pool) {
  // TODO: choose the limits from lab.md and use admission.run() for each job.
  const admission = createAdmission({ maxActive: 3, maxWaiting: 1 });
  return {
    stats: () => admission.stats(),
    async read(ticketId) {
      // TODO: acquire a client; use a parameterized, deliberately slow SELECT;
      // return the integer ticket ID; release in finally on every outcome.
      throw new Error('Complete the read(ticketId) exercise');
    },
  };
}
