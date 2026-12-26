import { ticket, health } from '../domain.mjs';

// Watt's Platformatic Service capability registers a Fastify plugin.
export default async function routes(server) {
  server.get('/tickets/101', async () => ticket());
  server.get('/health', async () => health());
}
