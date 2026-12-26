import Fastify from 'fastify';
import { installRequestLogs, requestLoggingOptions } from './fastify-logging.mjs';

// Optional Fastify/Pino bridge. Requires `npm ci` in this directory.
export function buildApp({ stream } = {}) {
  const app = Fastify(requestLoggingOptions(Fastify, stream));
  installRequestLogs(app);
  app.get('/tickets/:ticketId', {
    schema: {
      params: {
        type: 'object', required: ['ticketId'],
        properties: { ticketId: { type: 'string', pattern: '^[1-9][0-9]{0,5}$' } },
        additionalProperties: false
      }
    }
  }, async (request) => {
    const ticketId = Number(request.params.ticketId);
    await Promise.resolve();
    request.log.info({ event: 'ticket.lookup', ticketId }, 'ticket lookup');
    return { ticketId };
  });
  return app;
}
