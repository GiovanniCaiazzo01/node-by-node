import { createServer } from 'node:http';
import { planTicketReply } from '../21-http-requests-and-responses/solution.js';

// Create a server without opening a port. The caller controls its lifetime.
export function createTicketServer() {
  return createServer((request, response) => {
    const plan = planTicketReply({ method: request.method, path: request.url });
    response.writeHead(plan.status, plan.headers);
    // HEAD and 204 have no message body; the planner already models this.
    response.end(plan.body);
  });
}
