import { createMemoryCache } from './memory-cache.mjs';
import { createCachedReader, cacheKey } from './ticket-cache.mjs';
import { createTicketStore } from './ticket-store.mjs';

const principal = { id: 7, role: 'user' }; // Assume a verified session.
const repository = createTicketStore([
  { id: 12, ownerId: 7, title: 'Login issue', description: 'Cannot sign in', status: 'open', internalNote: 'private' },
]);
const cache = createMemoryCache();
const views = createCachedReader({ repository, cache, namespace: 'example' });

console.log((await views.read(principal, 12)).source); // database
console.log((await views.read(principal, 12)).source); // cache
await repository.editOwned(12, 7, { title: 'Login fixed' });
console.log((await views.read(principal, 12)).ticket.title); // Login issue (stale)
await cache.del(cacheKey(7, 12, 'example'));
console.log((await views.read(principal, 12)).ticket.title); // Login fixed
console.log(JSON.stringify(views.metrics())); // Observed counts, not timing results.
