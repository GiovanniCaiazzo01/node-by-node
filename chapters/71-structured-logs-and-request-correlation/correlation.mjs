import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

// One instance per logger: its store belongs to the async request chain.
export function createCorrelation({ write, makeId = randomUUID } = {}) {
  if (typeof write !== 'function' || typeof makeId !== 'function') {
    throw new TypeError('write and makeId must be functions');
  }

  const storage = new AsyncLocalStorage();

  function run(callback) {
    if (typeof callback !== 'function') throw new TypeError('callback must be a function');
    const reqId = makeId();
    if (typeof reqId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(reqId)) {
      throw new TypeError('makeId must return a safe request ID');
    }
    return storage.run({ reqId }, () => callback(reqId));
  }

  function log(event, details = {}) {
    if (typeof event !== 'string' || !/^[a-z][a-z0-9._-]{0,39}$/.test(event)) {
      throw new TypeError('event must be an application-controlled label');
    }
    if (details === null || typeof details !== 'object' || Array.isArray(details)) {
      throw new TypeError('details must be an object');
    }
    const { ticketId, statusCode } = details;
    if (ticketId !== undefined && (!Number.isSafeInteger(ticketId) || ticketId < 1)) {
      throw new TypeError('ticketId must be a positive integer');
    }
    if (statusCode !== undefined && (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599)) {
      throw new TypeError('statusCode must be an HTTP status');
    }

    // Construct an allow-listed record; never serialize arbitrary details or headers.
    const record = {
      level: 'info',
      event,
      ...(storage.getStore() ? { reqId: storage.getStore().reqId } : {}),
      ...(ticketId === undefined ? {} : { ticketId }),
      ...(statusCode === undefined ? {} : { statusCode })
    };
    write(JSON.stringify(record));
    return record;
  }

  return { run, log, currentId: () => storage.getStore()?.reqId };
}
