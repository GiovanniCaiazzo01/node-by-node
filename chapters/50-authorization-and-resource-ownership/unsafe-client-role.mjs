import Fastify from 'fastify';
import { createPgAccess } from './sql.mjs';
import { registerTicketRoutes } from './routes.mjs';

// DELIBERATELY UNSAFE: a valid login is incorrectly treated as an administrator.
// Run only with the disposable integration checker, never as a real server.
export function buildApp({ pool, now = () => Date.now() }) {
  const app = Fastify();
  const safe = createPgAccess(pool);
  registerTicketRoutes(app, {
    now,
    access: {
      findActiveSession: safe.findActiveSession,
      findVisible: (id, actorId) => safe.findVisible(id, actorId, true),
      renameVisible: (id, actorId, _isAdmin, title) => safe.renameVisible(id, actorId, true, title),
    },
  });
  return app;
}
