import { currentUser, login, logout } from './auth.mjs';

const credentialsSchema = {
  type: 'object', additionalProperties: false, required: ['email', 'password'],
  properties: {
    email: { type: 'string', minLength: 3, maxLength: 254 },
    password: { type: 'string', minLength: 12, maxLength: 256 },
  },
};
const publicUserSchema = {
  type: 'object', additionalProperties: false, required: ['id', 'email'],
  properties: { id: { type: 'integer' }, email: { type: 'string' } },
};
const tokenResponseSchema = {
  type: 'object', additionalProperties: false, required: ['token', 'expiresAt'],
  properties: { token: { type: 'string' }, expiresAt: { type: 'string' } },
};

export function registerAuthRoutes(app, { store, now = () => Date.now(), signOut = logout }) {
  if (!store || typeof store.findUser !== 'function') throw new TypeError('A session store is required');
  const noStore = (request, reply, done) => { reply.header('Cache-Control', 'no-store'); done(); };
  app.post('/auth/login', {
    onRequest: noStore,
    schema: { body: credentialsSchema, response: { 200: tokenResponseSchema } },
  }, async (request, reply) => {
    const result = await login(store, request.body, now);
    if (result.kind === 'invalid') return reply.code(400).send({ error: 'Invalid login data' });
    if (result.kind === 'denied') return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Invalid credentials' });
    return reply.code(200).send({ token: result.token, expiresAt: result.expiresAt });
  });

  app.get('/auth/me', { onRequest: noStore, schema: { response: { 200: publicUserSchema } } },
    async (request, reply) => {
      const user = await currentUser(store, request.headers.authorization, now);
      if (!user) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
      return reply.code(200).send(user);
    });

  app.post('/auth/logout', { onRequest: noStore }, async (request, reply) => {
    const authorization = request.headers.authorization;
    const user = await currentUser(store, authorization, now);
    if (!user) return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Authentication required' });
    // A previous check is not a replacement for server-side revocation.
    await signOut(store, authorization);
    return reply.code(204).send();
  });
}
