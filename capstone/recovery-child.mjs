// Run only from the disposable recovery checker.
import { once } from 'node:events';
import { openPool } from './db.mjs';
import { createSender, openQueue, openWorker, publishNext } from './notices.mjs';

const role = process.argv[2];
const pool = openPool();
if (role === 'relay-crash') {
  const queue = openQueue();
  await queue.waitUntilReady();
  await publishNext(pool, {
    async add(...args) {
      await queue.add(...args);
      process.exit(77); // Redis accepted the job. PostgreSQL still has the outstanding claim.
    },
  }, { leaseMs: 1500 });
  await queue.close();
  await pool.end();
} else if (role === 'worker-crash' || role === 'worker-replacement') {
  const sender = createSender(pool);
  const worker = openWorker(async (...args) => {
    await sender(...args);
    if (role === 'worker-crash') process.exit(77); // Receipt committed before the BullMQ acknowledgement.
  }, { lockDuration: 1000, stalledInterval: 500, maxStalledCount: 1 });
  worker.on('stalled', id => process.send?.({ stalled: id }));
  await worker.waitUntilReady();
  process.send?.({ ready: true });
  await once(process, 'SIGTERM');
  await worker.close();
  await pool.end();
} else {
  await pool.end();
  throw new Error('Unknown recovery role');
}
