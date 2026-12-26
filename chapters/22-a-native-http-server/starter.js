import { createServer } from 'node:http';
import { planTicketReply } from '../21-http-requests-and-responses/solution.js';

// Complete the request listener. Keep listening and closing outside this factory.
export function createTicketServer() {
  return createServer((_request, response) => {
    // TODO: pass the method and exact URL to planTicketReply.
    // TODO: send the planned status, headers and body on the response.
    response.writeHead(501, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('not implemented');
  });
}
