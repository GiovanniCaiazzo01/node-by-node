import { randomUUID } from 'node:crypto';

export function requestLoggingOptions(Fastify, stream) {
  return {
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    logger: {
      level: 'info',
      ...(stream ? { stream } : {}),
      redact: { paths: ['req.headers.authorization', 'req.headers.cookie'], censor: '[redacted]' },
      serializers: {
        req(request) { return { method: request.method, route: request.routeOptions?.url }; },
        res(reply) { return { statusCode: reply.statusCode }; },
      },
    },
  };
}

export function installRequestLogs(app) {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });
  app.addHook('onResponse', async (request, reply) => {
    request.log.info({
      event: 'http.response',
      method: request.method,
      route: request.routeOptions.url ?? '<unmatched>',
      statusCode: reply.statusCode,
      elapsedMs: reply.elapsedTime,
    });
  });
}
