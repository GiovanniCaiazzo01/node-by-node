import Fastify from 'fastify';
import { registerUser } from './registration.mjs';

const bodySchema = {
  type: 'object', additionalProperties: false, required: ['email', 'password'],
  properties: {
    email: { type: 'string', minLength: 3, maxLength: 254 },
    password: { type: 'string', minLength: 12, maxLength: 256 },
  },
};
const publicUser = {
  type: 'object', required: ['id', 'email'], additionalProperties: false,
  properties: { id: { type: 'integer' }, email: { type: 'string' } },
};

export function buildApp({ pool }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A database pool is required');
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });
  app.post('/users/register', {
    schema: { body: bodySchema, response: { 201: publicUser } },
  }, async (request, reply) => {
    try {
      const result = await registerUser(pool, request.body);
      if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid registration data' });
      if (result.kind === 'duplicate') return reply.code(409).send({ error: 'Registration unavailable' });
      return reply.code(201).send(result.user);
    } catch (error) {
      request.log.error({ err: error }, 'Registration failed');
      return reply.code(500).send({ error: 'Registration failed' });
    }
  });
  return app; // The caller owns the supplied pool and closes it separately.
}
