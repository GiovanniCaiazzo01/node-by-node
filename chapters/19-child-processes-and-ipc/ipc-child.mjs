// One request per child. This process is a trusted demonstration program.
let handled = false;

process.on('message', (request) => {
  if (handled) return;
  handled = true;

  const valid = request && typeof request === 'object' &&
    request.kind === 'ticket.request' &&
    typeof request.requestId === 'string' &&
    /^[a-f\d-]{36}$/.test(request.requestId) &&
    typeof request.ticketId === 'string' &&
    /^[a-zA-Z0-9_-]{1,32}$/.test(request.ticketId);

  if (!valid) {
    process.exitCode = 2;
    process.disconnect();
    return;
  }

  if (request.ticketId === 'hang') {
    setInterval(() => {}, 1000);
    return;
  }

  const common = { requestId: request.requestId, ticketId: request.ticketId };
  const reply = request.ticketId === 'missing'
    ? { kind: 'ticket.error', ...common, message: 'ticket not found' }
    : { kind: 'ticket.result', ...common, summary: `Ticket ${request.ticketId} ready` };

  process.send(reply, (error) => {
    if (error) process.exitCode = 1;
    if (process.connected) process.disconnect();
  });
});
