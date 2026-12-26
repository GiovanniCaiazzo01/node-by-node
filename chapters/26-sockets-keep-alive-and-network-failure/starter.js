import { Agent } from 'node:http';

export class ProbeError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'ProbeError';
    this.kind = kind;
    if (status !== undefined) this.status = status;
  }
}

// Lab: implement an HTTP/1.1 GET with a caller-owned Agent, a full deadline,
// bounded response bytes, and correct close/error handling.
export function probeTicket(port, options = {}) {
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535 ||
      options?.agent === undefined || !(options.agent instanceof Agent)) {
    throw new TypeError('provide a valid port and an HTTP Agent');
  }
  throw new Error('TODO: send the request and handle its lifecycle');
}
