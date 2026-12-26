// Execute only through live-demo.mjs, against its disposable queue namespace.
import { Worker } from 'bullmq';
import { setTimeout as sleep } from 'node:timers/promises';
import { localRedis, runQueue } from './guard.mjs';

const name = runQueue(process.argv[2]);
const connection = { ...localRedis(), maxRetriesPerRequest: null, connectTimeout: 2_000 };
const worker = new Worker(name, async job => {
  if (job.name !== 'ticket-status-email' ||
      !Number.isSafeInteger(job.data?.ticketId) || job.data.ticketId < 1) {
    throw new Error('invalid fixture job');
  }
  // Simulated dependency wait: this does not send an email.
  await sleep(250);
  return { simulated: true };
}, { connection, concurrency: 2 });

worker.on('error', error => {
  console.error(`Worker connection failure: ${error.message}`);
  process.exitCode = 1;
});

let closing = false;
process.on('message', async message => {
  if (message?.type !== 'stop' || closing) return;
  closing = true;
  try { await worker.close(); }
  catch (error) { console.error(`Worker close: ${error.message}`); process.exitCode = 1; }
  process.disconnect?.();
});
try {
  await worker.waitUntilReady();
  process.send?.({ type: 'ready' });
} catch (error) {
  console.error(`Worker startup: ${error.message}`);
  process.exitCode = 1;
  await worker.close();
  process.disconnect?.();
}
