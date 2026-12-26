import { createMemoryDatabase } from './outbox.mjs';

const db = createMemoryDatabase();
try {
  db.transaction(async tx => {
    tx.updateTicket({ ownerId: 7, ticketId: 12, status: 'resolved' });
    await Promise.resolve();
    throw new Error('delayed callback rejection');
  });
} catch (error) {
  console.log(`rejected callback: ${error.message}`);
}

// Let the unsupported callback's rejected Promise settle in a later turn.
await new Promise(resolve => setImmediate(resolve));
console.log(`unchanged ticket: ${db.readTicket(12).status}, pending: ${db.pending().length}`);
