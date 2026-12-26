import Fastify from 'fastify';
import { makeTicketRepository } from './repository.mjs';

export function buildApp({ repository = makeTicketRepository() } = {}) {
  const app = Fastify({ logger: false });
  app.get('/health', async () => ({ ok: true }));

  // Task: register a /desk plugin. Decorate only its context with the
  // injected repository, then register /customer and /staff child plugins.
  // The customer child must add customerLabel in its own context.
  // See lab.md for the exact routes and required responses.

  return app;
}
