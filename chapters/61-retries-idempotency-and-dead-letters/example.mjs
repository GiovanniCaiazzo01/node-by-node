import { createNoticeProcessor } from './notice.mjs';
import { inspectAttempts } from './attempt-model.mjs';

const delivered = new Set(); // Only the illustrative gateway retains this ledger.
let requests = 0;
const send = async (_change, { idempotencyKey }) => {
  requests++;
  if (requests === 1) throw new Error('gateway temporarily unavailable');
  if (!delivered.has(idempotencyKey)) delivered.add(idempotencyKey);
};
const processNotice = createNoticeProcessor(send);
const job = eventId => ({ name: 'ticket-status-email',
  data: { eventId, ownerId: 7, ticketId: 12, status: 'resolved' } });

const first = await inspectAttempts(processNotice, job('evt-00000001'));
console.log(`transient: ${first.state} after ${first.attemptsMade} attempts; planned ${first.plannedDelaysMs.join(',')}ms`);
const replay = await inspectAttempts(processNotice, job('evt-00000001'));
console.log(`replay: ${replay.state}; effects still ${delivered.size}`);
await inspectAttempts(processNotice, job('evt-00000002'));
console.log(`new event on the same ticket: effects now ${delivered.size}`);
const poison = await inspectAttempts(processNotice, { ...job('evt-00000003'), data: { ...job('evt-00000003').data, internalNote: 'private' } });
console.log(`poison: ${poison.state} after ${poison.attemptsMade} attempt (${poison.reason})`);
const outage = await inspectAttempts(createNoticeProcessor(async () => { throw new Error('offline'); }), job('evt-00000004'));
console.log(`outage: ${outage.state} after ${outage.attemptsMade} attempts (${outage.reason}); planned ${outage.plannedDelaysMs.join(',')}ms`);
