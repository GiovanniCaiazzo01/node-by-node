import { makeDesk } from './desk-fixture.mjs';
import { getTicket } from '../51-support-desk-crud/service.mjs';
import { changeTicketStatus } from '../52-administrative-workflows/admin.mjs';

const { repo, alice, bob, admin } = makeDesk();
console.log('Owner:', (await getTicket(repo, alice, 10)).kind);
console.log('Other owner:', (await getTicket(repo, bob, 10)).kind);
console.log('Admin change:', (await changeTicketStatus(repo, admin, 10,
  { expectedStatus: 'open', status: 'in_progress' })).kind);
console.log('Stale change:', (await changeTicketStatus(repo, admin, 10,
  { expectedStatus: 'open', status: 'in_progress' })).kind);
console.log('Owner now sees:', (await getTicket(repo, alice, 10)).ticket.status);
