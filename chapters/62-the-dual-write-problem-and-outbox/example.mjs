import { createMemoryDatabase, relayPending } from './outbox.mjs';
import { createWriter } from './solution.mjs';

const db = createMemoryDatabase();
const eventId = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'resolved' });
console.log(`committed: ${db.readTicket(12).status}, pending: ${db.pending().length}`);

const accepted = [];
try {
  await relayPending(db, async (_name, job, options) => {
    accepted.push({ job, options });
  }, { afterAdd: () => { throw new Error('relay stopped after enqueue'); } });
} catch (error) {
  console.log(`interrupted: ${error.message}, pending: ${db.pending().length}`);
}

await relayPending(db, async (_name, job, options) => {
  accepted.push({ job, options });
});
console.log(`replayed: ${accepted.length} enqueue calls, 1 event ID: ${eventId}`);
console.log(`final pending: ${db.pending().length}`);
