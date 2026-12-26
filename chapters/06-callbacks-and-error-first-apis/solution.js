import process from 'node:process';
import { readTicket } from './read-ticket.js';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node solution.js <ticket-file>');
  process.exitCode = 2;
} else {
  readTicket(filePath, (error, ticket) => {
    if (error) {
      console.error(`Could not load ticket: ${error.code ?? error.name}`);
      process.exitCode = 1;
      return;
    }

    console.log(`#${ticket.id} [${ticket.status}] ${ticket.title}`);
  });
}
