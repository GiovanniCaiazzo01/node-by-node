import { createRepository } from './memory.mjs';
import { createTicket, listTickets, getTicket, editTicket, deleteTicket } from './service.mjs';

// Pretend this principal was provided by Chapter 49's verified session lookup.
const alice = { id: 1, role: 'user' };
const bob = { id: 2, role: 'user' };
const repo = createRepository();
const created = await createTicket(repo, alice, {
  title: 'Login error', description: 'I cannot sign in to my account.',
});
const id = created.ticket.id;
console.log(created.kind, created.ticket.status);
console.log((await listTickets(repo, alice)).tickets.length);
console.log((await getTicket(repo, bob, id)).kind);
console.log((await editTicket(repo, alice, id, { title: 'Login error on mobile' })).ticket.title);
console.log((await deleteTicket(repo, alice, id)).kind);
console.log((await getTicket(repo, alice, id)).kind);
