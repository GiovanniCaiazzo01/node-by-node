import cluster from 'node:cluster';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { replacementsNeeded } from './plan.mjs';

// Only the local example forks this service. It never binds to a public interface.
if (cluster.isWorker) {
  let handled = 0;
  const server = createServer((request, response) => {
    response.setHeader('content-type', 'application/json');
    if (request.method !== 'GET' || request.url !== '/count') {
      response.writeHead(404).end(JSON.stringify({ error: 'not found' }));
      return;
    }
    handled += 1;
    response.writeHead(200).end(JSON.stringify({ workerId: cluster.worker.id, pid: process.pid, handled }));
  });
  server.requestTimeout = 3_000;
  server.headersTimeout = 4_000;

  process.on('message', (message) => {
    if (message?.kind === 'snapshot.request' && Number.isSafeInteger(message.token)) {
      process.send?.({ kind: 'snapshot.reply', token: message.token, handled });
    } else if (message?.kind === 'fail.demo') {
      // Simulate one worker dying. No HTTP endpoint exposes this operation.
      process.exit(17);
    }
  });
  server.listen(0, '127.0.0.1');
} else {
  const desired = 2;
  let restartBudget = 1;
  let stopping = false;
  let port;
  let restartWorkerId;
  let nextToken = 0;
  const listening = new Set();
  const notify = (message) => {
    if (process.connected) process.send(message);
  };
  const census = () => Object.values(cluster.workers ?? {}).map((worker) => ({
    workerId: worker.id, pid: worker.process.pid,
  })).sort((a, b) => a.workerId - b.workerId);

  cluster.setupPrimary({ exec: fileURLToPath(import.meta.url), execArgv: [] });
  cluster.on('listening', (worker, address) => {
    listening.add(worker.id);
    port ??= address.port;
    if (address.port !== port) {
      notify({ kind: 'fatal', reason: 'workers did not share one port' });
      stopping = true;
      cluster.disconnect();
      return;
    }
    if (listening.size === desired) {
      notify({ kind: restartWorkerId === worker.id ? 'restarted' : 'ready', port, workers: census() });
    }
  });
  cluster.on('exit', (worker, code, signal) => {
    listening.delete(worker.id);
    notify({ kind: 'worker.exit', workerId: worker.id, code, signal });
    if (stopping) return;
    const live = Object.keys(cluster.workers ?? {}).length;
    const permitted = replacementsNeeded({ desired, live, remainingRestarts: restartBudget, shuttingDown: stopping });
    if (permitted > 0) {
      restartBudget -= 1;
      restartWorkerId = cluster.fork().id;
    } else {
      notify({ kind: 'degraded', live });
    }
  });
  cluster.on('error', () => { notify({ kind: 'fatal', reason: 'cluster error' }); });
  for (let i = 0; i < desired; i++) cluster.fork();

  async function snapshot() {
    const workers = Object.values(cluster.workers ?? {});
    const token = ++nextToken;
    const answers = await Promise.all(workers.map((worker) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('snapshot deadline')), 2000);
      const onMessage = (message) => {
        if (message?.kind === 'snapshot.reply' && message.token === token) {
          finish(null, { workerId: worker.id, pid: worker.process.pid, handled: message.handled });
        }
      };
      const onExit = () => finish(new Error('worker exited before snapshot reply'));
      function finish(error, value) {
        clearTimeout(timeout);
        worker.off('message', onMessage);
        worker.off('exit', onExit);
        if (error) reject(error);
        else resolve(value);
      }
      worker.on('message', onMessage);
      worker.on('exit', onExit);
      worker.send({ kind: 'snapshot.request', token }, (error) => { if (error) finish(error); });
    })));
    return answers.sort((a, b) => a.workerId - b.workerId);
  }

  process.on('message', async (message) => {
    if (message?.kind === 'snapshot') {
      try { notify({ kind: 'snapshot', workers: await snapshot() }); }
      catch { notify({ kind: 'fatal', reason: 'snapshot failed' }); }
    } else if (message?.kind === 'fail') {
      const victim = cluster.workers?.[message.workerId];
      if (!stopping && victim) victim.send({ kind: 'fail.demo' });
    } else if (message?.kind === 'stop') {
      stopping = true; // Must be set BEFORE disconnect triggers worker exits.
      const deadline = setTimeout(() => {
        for (const worker of Object.values(cluster.workers ?? {})) worker.process.kill('SIGKILL');
        process.exitCode = 1;
      }, 3_000);
      cluster.disconnect(() => {
        clearTimeout(deadline);
        if (process.connected) process.send({ kind: 'stopped' }, () => process.disconnect());
      });
    }
  });
}
