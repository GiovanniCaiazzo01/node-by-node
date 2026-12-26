import Fastify from 'fastify';

// Build a fresh instance for each script or test; no port is opened here.
export function buildExampleApp() {
  const app = Fastify({ logger: false });
  const ticket = { id: 101, title: 'Printer not working' };

  app.get('/tickets/:id', async (request, reply) => {
    const text = request.params.id; // URL parameters arrive as strings.
    const id = Number(text);
    if (!/^[1-9][0-9]*$/.test(text) || !Number.isSafeInteger(id)) {
      return reply.code(400).send({ error: 'Invalid ticket id' });
    }
    if (id !== ticket.id) {
      return reply.code(404).send({ error: 'Ticket not found' });
    }
    return ticket; // Returning an object sends JSON with status 200.
  });

  return app;
}
