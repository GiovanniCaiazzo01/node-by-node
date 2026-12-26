import { readFile } from 'node:fs';

const ticketFile = new URL('./fixtures/open-ticket.json', import.meta.url);

console.log('1. Request ticket file');

readFile(ticketFile, 'utf8', (error, text) => {
  if (error) {
    console.error('Could not read ticket: ' + (error.code ?? error.name));
    process.exitCode = 1;
    return;
  }

  let ticket;
  try {
    ticket = JSON.parse(text);
  } catch (parseError) {
    console.error('Could not parse ticket: ' + parseError.name);
    process.exitCode = 1;
    return;
  }

  console.log('3. File callback: ticket #' + ticket.id);

  // From inside this I/O callback, check runs before this new timer.
  setTimeout(() => console.log('5. Timer after I/O'), 0);
  setImmediate(() => console.log('4. Immediate after I/O'));
});

console.log('2. Continue synchronous work');
