// Your implementation goes here. Keep the exported contract unchanged.
export class UpstreamError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'UpstreamError';
    this.kind = kind;
    if (status !== undefined) this.status = status;
  }
}

export async function fetchTicket(baseUrl, ticketId, options = {}) {
  throw new Error('Implement fetchTicket in your own lab-answer.js');
}
