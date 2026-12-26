import process from 'node:process';
import { readTicket } from './read-ticket.js';

const file = new URL('./fixtures/open-ticket.json', import.meta.url);

console.log('1. Request the ticket');
readTicket(file, (error, ticket) => {
  if (error) {
    console.error(`Could not load ticket: ${error.code ?? error.name}`);
    process.exitCode = 1;
    return;
  }

  console.log(`3. Ticket #${ticket.id}: ${ticket.title}`);
});
console.log('2. Continue running this script');
