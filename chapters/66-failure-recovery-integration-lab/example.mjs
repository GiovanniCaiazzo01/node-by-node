import { createMemoryDatabase } from '../62-the-dual-write-problem-and-outbox/outbox.mjs';
import { createWriter } from '../62-the-dual-write-problem-and-outbox/solution.mjs';
import { createQueueFixture, createSenderFixture } from './fixture.mjs';
import { createRecoveryCycle } from './solution.mjs';

const db = createMemoryDatabase();
const eventId = createWriter(db)({ ownerId: 7, ticketId: 12, status: 'resolved' });
const queue = createQueueFixture();
const sender = createSenderFixture();
const nextRun = () => createRecoveryCycle({ db, queue, send: sender.send });
console.log(`committed: ${db.readTicket(12).status}, pending intents: ${db.pending().length}`);
queue.setAvailable(false);
try { await nextRun()(); } catch { console.log(`queue offline: pending intents ${db.pending().length}`); }
queue.setAvailable(true);
try { await nextRun()({ afterEnqueue: () => { throw new Error('relay crashed'); } }); }
catch { console.log(`relay crashed: queued jobs ${queue.pending().length}, pending intents ${db.pending().length}`); }
try { await nextRun()({ afterEffect: () => { throw new Error('worker crashed'); } }); }
catch { console.log(`worker crashed: queued jobs ${queue.pending().length}, deliveries ${sender.deliveries().length}`); }
await nextRun()();
console.log(`recovered: ${eventId}, queued jobs ${queue.pending().length}, deliveries ${sender.deliveries().length}`);
