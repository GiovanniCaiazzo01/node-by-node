import { readFile } from 'node:fs';

const [ticketFile, extra] = process.argv.slice(2);
if (!ticketFile || extra !== undefined) {
  console.error('Usage: node lab-answer.js <ticket-file>');
  process.exitCode = 2;
} else {
  console.log('1. Started ticket read');

  readFile(ticketFile, 'utf8', (error, text) => {
    if (error) {
      console.error('Could not load ticket: ' + (error.code ?? error.name));
      process.exitCode = 1;
      return;
    }

    let ticket;
    try {
      ticket = JSON.parse(text);
    } catch (parseError) {
      console.error('Could not load ticket: ' + parseError.name);
      process.exitCode = 1;
      return;
    }

    console.log('3. Read ticket #' + ticket.id);

    // A check-phase callback scheduled during I/O precedes this timer.
    setTimeout(() => console.log('5. Timer: follow-up'), 0);
    setImmediate(() => console.log('4. Check: ready to show ticket'));
  });

  console.log('2. Doing other work');
}
