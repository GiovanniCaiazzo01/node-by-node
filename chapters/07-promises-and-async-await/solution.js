import { readTicket } from './read-ticket.js';

const [firstPath, secondPath, extra] = process.argv.slice(2);
if (!firstPath || !secondPath || extra !== undefined) {
  console.error('Usage: node solution.js <first-ticket> <second-ticket>');
  process.exitCode = 2;
} else {
  try {
    const tickets = await Promise.all([
      readTicket(firstPath),
      readTicket(secondPath),
    ]);

    for (const ticket of tickets) {
      console.log(`#${ticket.id} [${ticket.status}] ${ticket.title}`);
    }
  } catch (error) {
    console.error(`Could not load tickets: ${error.code ?? error.name}`);
    process.exitCode = 1;
  }
}
