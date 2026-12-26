import Fastify from 'fastify';

export function buildApp() {
  const app = Fastify({ logger: false });
  const tickets = [{ id: 101, title: 'Printer not working' }];
  let nextId = 102;

  app.get('/tickets/:id', async (request, reply) => {
    const text = request.params.id;
    const id = Number(text);
    if (!/^[1-9][0-9]*$/.test(text) || !Number.isSafeInteger(id)) {
      return reply.code(400).send({ error: 'Invalid ticket id' });
    }
    const ticket = tickets.find(item => item.id === id);
    if (!ticket) {
      return reply.code(404).send({ error: 'Ticket not found' });
    }
    return ticket;
  });

  app.post('/tickets', async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        typeof body.title !== 'string') {
      return reply.code(400).send({ error: 'Title must be text' });
    }
    const title = body.title.trim();
    if (title.length < 1 || title.length > 80) {
      return reply.code(400).send({ error: 'Title must be 1–80 characters' });
    }
    const ticket = { id: nextId++, title };
    tickets.push(ticket);
    return reply.code(201).header('Location', `/tickets/${ticket.id}`).send(ticket);
  });

  return app;
}
