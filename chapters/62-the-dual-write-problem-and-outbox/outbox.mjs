import { statusPayload } from '../60-bullmq-and-durable-job-queues/producer.mjs';

// A deterministic teaching model. It is NOT a PostgreSQL transaction or a queue.
export function createMemoryDatabase({ failOnIntent = false } = {}) {
  let tickets = new Map([[12, { id: 12, ownerId: 7, status: 'open' }]]);
  let outbox = new Map();
  let sequence = 0;

  function transaction(work) {
    if (typeof work !== 'function') throw new TypeError('transaction callback required');
    const stagedTickets = new Map([...tickets].map(([id, row]) => [id, { ...row }]));
    const stagedOutbox = new Map([...outbox].map(([id, row]) => [id, { ...row }]));
    let nextSequence = sequence;
    const tx = {
      updateTicket({ ownerId, ticketId, status }) {
        statusPayload({ ownerId, ticketId, status });
        const ticket = stagedTickets.get(ticketId);
        if (!ticket || ticket.ownerId !== ownerId) throw new Error('ticket not owned or missing');
        if (ticket.status === status) throw new Error('status already set');
        stagedTickets.set(ticketId, { ...ticket, status });
      },
      insertIntent({ ownerId, ticketId, status }) {
        statusPayload({ ownerId, ticketId, status });
        if (failOnIntent) throw new Error('outbox insert failed');
        const ticket = stagedTickets.get(ticketId);
        if (!ticket || ticket.ownerId !== ownerId || ticket.status !== status) {
          throw new Error('intent must match the staged ticket change');
        }
        const eventId = `evt-${String(++nextSequence).padStart(8, '0')}`;
        stagedOutbox.set(eventId, { eventId, ownerId, ticketId, status, published: false });
        return eventId;
      }
    };
    const result = work(tx);
    if (result && typeof result.then === 'function') {
      // Refuse asynchronous work, but observe its eventual rejection so it cannot
      // terminate Node after this synchronous TypeError has already been caught.
      // This does not cancel any asynchronous side effects started by the callback.
      void Promise.resolve(result).catch(() => {});
      throw new TypeError('async transaction unsupported in teaching model');
    }
    // Publish both staged maps only after the callback succeeds.
    tickets = stagedTickets;
    outbox = stagedOutbox;
    sequence = nextSequence;
    return result;
  }

  return {
    transaction,
    readTicket(id) { const row = tickets.get(id); return row && { ...row }; },
    pending() { return [...outbox.values()].filter(row => !row.published).map(row => ({ ...row })); },
    allIntents() { return [...outbox.values()].map(row => ({ ...row })); },
    markPublished(eventId) {
      const row = outbox.get(eventId);
      if (!row) throw new Error('unknown event');
      outbox.set(eventId, { ...row, published: true });
    }
  };
}

// Publishing and marking sent are two different writes. A crash between them
// leaves the event pending, so a later pass can send it again.
export async function relayPending(db, add, { afterAdd = () => {} } = {}) {
  for (const event of db.pending()) {
    const { eventId, ownerId, ticketId, status } = event;
    await add('ticket-status-email', { eventId, ownerId, ticketId, status }, { jobId: eventId });
    await afterAdd(eventId);
    db.markPublished(eventId);
  }
}
