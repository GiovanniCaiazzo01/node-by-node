import Fastify from 'fastify';
import { normalizeEmail } from './registration.mjs';

// Deliberately incorrect: a unique constraint does not make plaintext storage safe.
export function buildApp({ pool }) {
  const app = Fastify();
  app.post('/users/register', async (request, reply) => {
    const email = normalizeEmail(request.body?.email);
    if (!email || typeof request.body?.password !== 'string') {
      return reply.code(400).send({ error: 'Invalid registration data' });
    }
    const result = await pool.query(
      'INSERT INTO desk_ch48_lab.users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, email',
      [email, request.body.password], // Incorrect: stored in clear text.
    );
    return result.rowCount ? reply.code(201).send(result.rows[0]) : reply.code(409).send({ error: 'Registration unavailable' });
  });
  return app;
}
