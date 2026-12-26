import { createServer as createHttpServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

export function createDeskServer(tracer) {
  return createHttpServer((request, response) => {
    // Every request gets a server-created ID, even if the caller supplies one.
    void tracer.run(async (reqId) => {
      const match = /^\/tickets\/(1|2)$/.exec(request.url ?? '');
      if (request.method !== 'GET' || !match) {
        tracer.log('request.rejected', { statusCode: 404 });
        response.writeHead(404, { 'x-request-id': reqId });
        response.end('Not found');
        return;
      }
      const ticketId = Number(match[1]);
      tracer.log('request.start', { ticketId });
      await delay(ticketId === 1 ? 15 : 1);
      tracer.log('ticket.lookup', { ticketId, statusCode: 200 });
      response.writeHead(200, {
        'content-type': 'application/json',
        'x-request-id': reqId
      });
      response.end(JSON.stringify({ ticketId }));
    }).catch(() => {
      // Avoid returning an internal exception or its stack to the caller.
      if (!response.headersSent) response.writeHead(500);
      response.end('Internal Server Error');
    });
  });
}
