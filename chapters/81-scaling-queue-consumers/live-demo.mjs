// Optional real Redis/BullMQ integration. Do not run against a shared Redis.
import { Queue } from 'bullmq';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { localRedis, LOCAL_REDIS_URL } from './guard.mjs';

const queueName = `desk-ch81-${randomUUID().replaceAll('-', '')}`;
const connection = {
  ...localRedis(),
  maxRetriesPerRequest: 1,
  connectTimeout: 2_000,
  commandTimeout: 2_000,
  // This one-shot demo exits if its local Redis connection cannot recover.
  retryStrategy: attempt => attempt === 1 ? 100 : null,
};
const queue = new Queue(queueName, { connection });
queue.on('error', error => console.error(`Queue connection failure: ${error.message}`));
const children = [];
const workerPath = fileURLToPath(new URL('./live-consumer.mjs', import.meta.url));

function startConsumer() {
  const child = spawn(process.execPath, [workerPath, queueName], {
    env: { ...process.env, REDIS_URL: LOCAL_REDIS_URL },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  children.push(child);
  child.stderr.on('data', data => process.stderr.write(data));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('live consumer startup timeout')), 6_000);
    child.once('message', message => {
      clearTimeout(timer);
      if (message?.type === 'ready') resolve();
      else reject(new Error('unexpected consumer startup message'));
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('consumer exited during startup')); });
  });
}

async function stopConsumer(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 3_000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    if (child.connected) child.send({ type: 'stop' });
    else child.kill('SIGTERM');
  });
}

let stoppedSafely = false;
let queueReady = false;
try {
  await queue.waitUntilReady();
  queueReady = true;
  await queue.setGlobalConcurrency(3);
  if (await queue.getGlobalConcurrency() !== 3) throw new Error('global concurrency setting not visible');
  await Promise.all([startConsumer(), startConsumer()]);
  for (let ticketId = 1; ticketId <= 8; ticketId++) {
    await queue.add('ticket-status-email', { ticketId }, {
      attempts: 2, backoff: { type: 'fixed', delay: 1_000 }, removeOnComplete: false, removeOnFail: false
    });
  }
  let peakActive = 0;
  let counts;
  const end = Date.now() + 12_000;
  while (Date.now() < end) {
    counts = await queue.getJobCounts('active', 'wait', 'completed', 'failed', 'delayed');
    peakActive = Math.max(peakActive, counts.active ?? 0);
    if (counts.failed) throw new Error('fixture job failed; inspect isolated queue');
    if (counts.completed === 8) break;
    await sleep(15);
  }
  if (counts?.completed !== 8 || peakActive > 3 || peakActive < 2) {
    throw new Error(`unexpected counts or sampling: ${JSON.stringify({ counts, peakActive })}`);
  }
  console.log(`completed jobs: ${counts.completed}; observed peak active: ${peakActive}; global cap: 3`);
  console.log('Two independent BullMQ Worker processes used local concurrency 2 each.');
} catch (error) {
  console.error(queueReady
    ? `FAIL: ${error.message}`
    : `FAIL: Redis at 127.0.0.1:16379 is unavailable. Start the Chapter 56 Redis fixture and rerun npm run demo:live. (${error.message})`);
  process.exitCode = 1;
} finally {
  try {
    await Promise.all(children.map(stopConsumer));
    stoppedSafely = children.every(child => child.exitCode !== null || child.signalCode !== null);
  } catch (error) { console.error(`Child cleanup: ${error.message}`); process.exitCode = 1; }
  // Never obliterate a queue while a consumer might still be working.
  if (stoppedSafely && queueReady) {
    try { await queue.obliterate({ force: true }); console.log('removed this run\'s isolated queue'); }
    catch (error) { console.error(`Queue cleanup: ${error.message}`); process.exitCode = 1; }
  } else if (!stoppedSafely) {
    console.error(`Queue ${queueName} left in place: consumer termination unconfirmed`);
    process.exitCode = 1;
  }
  try { await queue.close(); }
  catch (error) { console.error(`Queue close: ${error.message}`); process.exitCode = 1; }
}
