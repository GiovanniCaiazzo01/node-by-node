import { Worker } from 'bullmq';
import { assertLocalRedis, assertRunQueue } from './guard.mjs';
import { createStatusProcessor } from './processor.mjs';

const queueName = assertRunQueue(process.argv[2]);
const connection = { ...assertLocalRedis(), maxRetriesPerRequest: null, connectTimeout: 2_000 };
const worker = new Worker(queueName, createStatusProcessor(async ({ ticketId }) => {
  // This chapter does not send real email or promise it was delivered.
  console.log(`worker requested simulated email for ticket ${ticketId}`);
}), { connection, concurrency: 1 });
worker.on('error', error => console.error('Worker error:', error.message));
worker.once('completed', async () => {
  console.log('worker completed one job');
  await worker.close();
});
worker.once('failed', async (_job, error) => {
  console.error('Worker processing failed:', error.message);
  process.exitCode = 1;
  await worker.close();
});
