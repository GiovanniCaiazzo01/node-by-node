import { createRepository } from './memory.mjs';
import { trustedPrincipal, readTicket, renameTicket } from './policy.mjs';

const repository = createRepository([
  { id: 101, ownerId: 1, title: 'Cannot sign in', status: 'open' },
  { id: 202, ownerId: 2, title: 'Invoice issue', status: 'open' },
]);
const user = trustedPrincipal({ id: 1, role: 'user' });
const admin = trustedPrincipal({ id: 9, role: 'admin' });
console.log('Owner reads own:', (await readTicket(repository, user, 101)).kind);
console.log('Owner reads another:', (await readTicket(repository, user, 202)).kind);
console.log('Admin reads another:', (await readTicket(repository, admin, 202)).kind);
console.log('Owner renames another:', (await renameTicket(repository, user, 202, 'Changed title')).kind);
