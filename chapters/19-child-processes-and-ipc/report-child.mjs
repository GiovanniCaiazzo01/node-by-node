// A trusted local script used to demonstrate a separate Node.js process.
const ticketId = process.argv[2];
if (ticketId === 'fail') {
  console.error('ticket unavailable');
  process.exitCode = 3;
} else if (ticketId === 'large') {
  process.stdout.write('x'.repeat(4096));
} else if (ticketId === 'hang') {
  setInterval(() => {}, 1000);
} else {
  process.stdout.write(`Ticket ${ticketId} exported\n`);
}
