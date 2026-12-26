import { createRepository } from './memory.mjs';
import { listAdminQueue, changeTicketStatus } from './admin.mjs';

const admin = { id: 7, role: 'admin' }; // Already authenticated, for this demo only.
const user = { id: 8, role: 'user' };
const repository = createRepository([
  { id: 10, ownerId: 8, title: 'Cannot sign in', description: 'Login fails', status: 'open' },
  { id: 11, ownerId: 9, title: 'Slow upload', description: 'File transfer stalls', status: 'open' },
  { id: 12, ownerId: 8, title: 'Old problem', description: 'Already fixed', status: 'resolved' },
]);
const first = await listAdminQueue(repository, admin, { limit: 2 });
console.log(first.tickets.map((ticket) => ticket.id).join(','), first.nextAfter);
const second = await listAdminQueue(repository, admin, { limit: 2, after: first.nextAfter });
console.log(second.tickets.map((ticket) => ticket.id).join(','), second.nextAfter);
console.log((await listAdminQueue(repository, user)).kind);
console.log((await changeTicketStatus(repository, admin, 10,
  { expectedStatus: 'open', status: 'in_progress' })).ticket.status);
console.log((await changeTicketStatus(repository, admin, 10,
  { expectedStatus: 'open', status: 'in_progress' })).kind);
