// Unsafe: it recommends a rollback before checking security or
// schema compatibility, and confuses a queue backlog with lost work.
export function planIncident(snapshot) {
  if (snapshot.ticketErrorSpike) {
    return { priority: 'availability', action: 'consider-app-rollback', reason: 'Errors increased.' };
  }
  if (snapshot.queueBacklog) {
    return { priority: 'delivery', action: 'clear-queue', reason: 'Remove the backlog.' };
  }
  return { priority: 'observe', action: 'continue-monitoring', reason: 'No error spike.' };
}
