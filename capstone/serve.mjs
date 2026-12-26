import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { buildApp } from './app.mjs';
import { openPool } from './db.mjs';
import { observeApi } from './observe-api.mjs';
import { createSender, openQueue, openWorker, publishNext } from './notices.mjs';

const role = process.argv[2];
if (process.argv.length !== 3 || !['api', 'relay', 'worker'].includes(role)) {
  console.error('Usage: node serve.mjs api|relay|worker');
  process.exit(2);
}

const stop = new AbortController();
const { signal } = stop;
// Keep the listeners: with `npm start`, one Ctrl+C can deliver SIGINT twice.
process.on('SIGINT', () => stop.abort());
process.on('SIGTERM', () => stop.abort());
async function waitForStop() {
  if (!signal.aborted) await once(signal, 'abort');
}

const target = process.env.CAPSTONE_TARGET ?? 'source';
if (!['source', 'restore', 'compose'].includes(target)) {
  console.error('CAPSTONE_TARGET must be source, restore or compose');
  process.exit(2);
}
const compose = target === 'compose';
const dependencies = { restore: target === 'restore', compose };
const relayPace = process.env.CAPSTONE_RELAY_PACE ?? 'idle-only';
if (role === 'relay' && !['idle-only', 'per-event'].includes(relayPace)) {
  console.error('CAPSTONE_RELAY_PACE must be idle-only or per-event');
  process.exit(2);
}
const pool = openPool(undefined, dependencies);
try {
  if (role === 'api') {
    const rawPort = process.env.CAPSTONE_PORT ?? '3086';
    if (!/^\d{1,5}$/.test(rawPort) || Number(rawPort) > 65535) {
      throw new Error('CAPSTONE_PORT must be an integer from 0 to 65535');
    }
    const app = buildApp(pool);
    const endObservation = process.connected && process.env.CAPSTONE_MEASURE === '1' ? observeApi(pool) : undefined;
    try {
      const url = await app.listen({ host: compose ? '0.0.0.0' : '127.0.0.1', port: Number(rawPort) });
      console.log(`Support Desk listening at ${url}`);
      process.send?.({ ready: true, url });
      await waitForStop();
    } finally {
      endObservation?.();
      await app.close();
    }
  } else if (role === 'worker') {
    const worker = openWorker(createSender(pool), dependencies);
    try {
      worker.once('ready', () => console.log('Notice worker ready'));
      await waitForStop();
    } finally {
      await worker.close();
    }
  } else {
    let queue;
    try {
      console.log('Outbox relay started');
      process.send?.({ ready: true });
      while (!signal.aborted) {
        queue ??= openQueue(dependencies);
        try {
          const published = await publishNext(pool, queue);
          if (published && relayPace === 'idle-only') continue;
        } catch (error) {
          console.error('Publication deferred:', error.code ?? error.name);
          await queue.close().catch(() => {});
          queue = undefined;
        }
        await delay(250, undefined, { signal }).catch(error => {
          if (error.name !== 'AbortError') throw error;
        });
      }
    } finally {
      await queue?.close();
    }
  }
} finally {
  await pool.end();
}
