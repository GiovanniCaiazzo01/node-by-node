import Fastify from 'fastify';

// Implement the chapter 46 lab by composing the service and repository.
export function buildApp({ repository } = {}) {
  const app = Fastify({ logger: false });
  // Add PATCH /tickets/:id/status. See lab.md for the contract.
  return app;
}
