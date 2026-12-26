import { Queue } from 'bullmq';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assertLocalRedis } from './guard.mjs';
import { createTicketJob } from './producer.mjs';

const connection = {
  ...assertLocalRedis(),
  maxRetriesPerRequest: 1,
  connectTimeout: 2_000,
  commandTimeout: 2_000,
  // This one-shot demo exits if its local Redis connection cannot recover.
  retryStrategy: attempt => attempt === 1 ? 100 : null,
};
const queueName = `desk-ch60-${randomUUID().replaceAll('-', '')}`;
const queue = new Queue(queueName, { connection });
queue.on('error', error => console.error('Queue connection:', error.message));
let child;
let queueReady = false;
try {
  await queue.waitUntilReady();
  queueReady = true;
  const enqueue = createTicketJob(queue);
  const job = await enqueue({ ownerId: 7, ticketId: 12, status: 'resolved' });
  if (await job.getState() !== 'waiting') throw new Error('expected waiting before worker starts');
  console.log('job waiting while worker is offline');
  child = spawn(process.execPath, [fileURLToPath(new URL('./worker-once.mjs', import.meta.url)), queueName], {
    env: { ...process.env, REDIS_URL: 'redis://127.0.0.1:16379' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', data => process.stdout.write(data));
  child.stderr.on('data', data => process.stderr.write(data));
  const exitCode = await new Promise((resolve, reject) => {
    const deadline = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('worker exceeded 12-second demo limit')); }, 12_000);
    child.once('error', error => { clearTimeout(deadline); reject(error); });
    child.once('exit', code => { clearTimeout(deadline); resolve(code); });
  });
  if (exitCode !== 0) throw new Error(`separate worker exited ${exitCode}`);
  if (await job.getState() !== 'completed') throw new Error('expected completed job after worker exit');
  console.log('job completed by a separate process');
} catch (error) {
  console.error(queueReady
    ? `FAIL: ${error.message}`
    : `FAIL: Redis at 127.0.0.1:16379 is unavailable. Start the Chapter 56 Redis fixture and rerun npm run demo:live. (${error.message})`);
  process.exitCode = 1;
} finally {
  if (child?.exitCode === null) child.kill('SIGKILL');
  // Safe only because this queue was created with a fresh random name in this run.
  if (queueReady) {
    try { await queue.obliterate({ force: true }); console.log('removed isolated demo queue'); }
    catch (error) { console.error(`Cleanup failed: ${error.message}`); process.exitCode = 1; }
  }
  await queue.close();
}
