import { readTicket } from './read-ticket.js';

const paths = [
  new URL('./fixtures/open-ticket.json', import.meta.url),
  new URL('./fixtures/resolved-ticket.json', import.meta.url),
];

async function main() {
  console.log('1. Request both tickets');
  const pending = Promise.all(paths.map((path) => readTicket(path)));
  console.log('2. Continue while the reads are pending');

  const tickets = await pending;
  console.log(`3. Tickets in input order: ${tickets.map((ticket) => `#${ticket.id}`).join(', ')}`);
}

try {
  await main();
} catch (error) {
  console.error(`Could not load tickets: ${error.code ?? error.name}`);
  process.exitCode = 1;
}
