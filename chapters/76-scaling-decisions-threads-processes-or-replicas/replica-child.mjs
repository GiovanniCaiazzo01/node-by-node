// A process-local counter is intentionally *not* shared between replicas.
let handled = 0;
process.on('message', message => {
  if (message?.kind !== 'ticket.view' || typeof message.id !== 'string') return;
  handled++;
  process.send?.({ kind: 'ticket.result', id: message.id, handled, pid: process.pid });
});
