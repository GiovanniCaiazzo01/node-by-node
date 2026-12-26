import { once } from 'node:events';
import { CpuPool } from './pool.mjs';
import { createReportServer } from './server.mjs';

const pool = new CpuPool({ size: 2, maxQueued: 2 });
const server = createReportServer(pool);
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const burst = Promise.all(Array.from({ length: 6 }, async () => {
    const response = await fetch(base + '/reports?limit=300000');
    return response.status;
  }));
  // Ask for health while the Workers are still calculating.
  const healthy = await fetch(base + '/health');
  const unfinished = pool.stats.active + pool.stats.queued;
  const offered = await burst;
  const invalid = await fetch(base + '/reports?limit=wrong');
  console.log('6 offered: ' + offered.filter((code) => code === 200).length + ' completed; ' + offered.filter((code) => code === 503).length + ' overloaded');
  console.log('Health: ' + healthy.status + ' with ' + unfinished + ' reports unfinished; invalid input: ' + invalid.status);
  console.log('Pool: workers=' + pool.stats.workers + ', peak active=' + pool.stats.peakActive + ', rejected=' + pool.stats.rejected);
  console.log('Observed average queue wait (accepted): ' + (pool.stats.totalQueueWaitMs / pool.stats.completed).toFixed(1) + ' ms');
  console.log('Observed average Worker-slot time: ' + (pool.stats.totalWorkerBusyMs / pool.stats.completed).toFixed(1) + ' ms');
} finally {
  try {
    if (server.listening) {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  } finally {
    await pool.close();
  }
}
