import Fastify from 'fastify';
import { draftSchema, publicTicketSchema } from './schemas.mjs';

export function buildApp() {
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  const tickets = [];
  let nextId = 101;

  app.post('/tickets', {
    schema: { body: draftSchema, response: { 201: publicTicketSchema } }
  }, async (request, reply) => {
    const ticket = {
      id: nextId++,
      title: request.body.title,
      status: 'open',
      ownerId: 1,
      internalNote: 'Training-only staff note'
    };
    tickets.push(ticket);
    reply.code(201).header('location', `/tickets/${ticket.id}`);
    return ticket;
  });

  app.get('/tickets/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', pattern: '^[1-9][0-9]*$', maxLength: 10 } }
      },
      response: { 200: publicTicketSchema }
    }
  }, async (request, reply) => {
    const ticket = tickets.find((item) => item.id === Number(request.params.id));
    if (!ticket) return reply.code(404).send({ error: 'Not Found' });
    return ticket;
  });

  return app;
}
