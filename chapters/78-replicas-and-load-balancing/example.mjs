import assert from 'node:assert/strict';
import { startReplica, stopReplica } from './lifecycle.mjs';
import { startProxy } from './proxy.mjs';

let alpha;
let bravo;
let proxy;

async function request() {
  const result = await fetch(`http://127.0.0.1:${proxy.port}/tickets`, {
    signal: AbortSignal.timeout(1500),
  });
  return { status: result.status, body: await result.json() };
}

try {
  alpha = await startReplica('alpha');
  bravo = await startReplica('bravo');
  proxy = await startProxy([alpha, bravo]);

  const first = [];
  for (let index = 0; index < 6; index += 1) first.push(await request());
  assert.deepEqual(first.map((item) => item.body.replica), [
    'alpha', 'bravo', 'alpha', 'bravo', 'alpha', 'bravo',
  ]);
  assert.notEqual(alpha.pid, bravo.pid);
  assert.deepEqual(first.map((item) => item.body.localRequests), [1, 1, 2, 2, 3, 3]);
  console.log(`Six requests: alpha=3, bravo=3; distinct PIDs=${alpha.pid !== bravo.pid}`);

  await stopReplica(alpha);
  const afterStop = [];
  for (let index = 0; index < 3; index += 1) afterStop.push(await request());
  assert(afterStop.every((item) => item.status === 200 && item.body.replica === 'bravo'));
  console.log(`After alpha stops: three responses from bravo (HTTP ${afterStop[0].status})`);

  await stopReplica(bravo);
  const unavailable = await request();
  assert.equal(unavailable.status, 503);
  console.log('After both stop: HTTP 503 (no ready replicas)');
} finally {
  if (proxy) await proxy.close();
  await Promise.all([stopReplica(alpha), stopReplica(bravo)]);
}
