import { createAdmission } from './admission.mjs';

export function createDispatcher(pool) {
  const admission = createAdmission({ maxActive: 3, maxWaiting: 1 });
  return {
    stats: () => admission.stats(),
    read(ticketId) {
      return admission.run(async () => {
        const client = await pool.connect();
        // The pool stops listening once a client is checked out. Losing the
        // connection must reject the query, not crash the process.
        const onError = () => {};
        client.on('error', onError);
        let completed = false;
        try {
          const { rows } = await client.query(
            'SELECT $1::integer AS ticket_id, pg_sleep(0.12)', [ticketId],
          );
          completed = true;
          return rows[0].ticket_id;
        } finally {
          client.removeListener('error', onError);
          client.release(!completed);
        }
      });
    },
  };
}
