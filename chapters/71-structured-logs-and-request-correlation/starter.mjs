import { randomUUID } from 'node:crypto';

// A tempting shortcut: one variable for the entire process.
// Two overlapping requests overwrite one another's IDs.
export function createCorrelation({ write, makeId = randomUUID } = {}) {
  if (typeof write !== 'function' || typeof makeId !== 'function') throw new TypeError('invalid options');
  let currentId;
  return {
    run(callback) {
      currentId = makeId();
      return callback(currentId);
    },
    currentId: () => currentId,
    log(event, details = {}) {
      const record = { level: 'info', event, reqId: currentId, ...details };
      write(JSON.stringify(record));
      return record;
    }
  };
}
