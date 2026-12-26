import Fastify from 'fastify';
import { draftSchema, publicTicketSchema } from './schemas.mjs';

export function buildExample() {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  app.post('/preview', {
    schema: { body: draftSchema, response: { 200: publicTicketSchema } }
  }, async (request) => ({
    id: 7,
    title: request.body.title,
    status: 'open',
    internalNote: 'Do not return this field'
  }));
  return app;
}
