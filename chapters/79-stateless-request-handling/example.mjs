import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { startChild, seedSession, stopChild } from './lifecycle.mjs';

const token = () => randomBytes(24).toString('base64url');
export async function runExample() {
  let store;
  let alpha;
  let bravo;
  const owner = token();
  const outsider = token();
  try {
    store = await startChild('store.mjs');
    await seedSession(store, owner, 'u-1');
    await seedSession(store, outsider, 'u-2');
    alpha = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'alpha' });
    bravo = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'bravo' });

    const request = async (replica, credential = owner) => {
      const result = await fetch(`http://127.0.0.1:${replica.port}/tickets/t-101`, {
        headers: credential ? { authorization: `Bearer ${credential}` } : {},
        signal: AbortSignal.timeout(1800),
      });
      return { status: result.status, body: await result.json() };
    };
    const first = await request(alpha);
    const second = await request(bravo);
    const crossOwner = await request(bravo, outsider);
    const missing = await request(alpha, null);
    console.log(`Owner on alpha/bravo: ${first.status}/${second.status}; distinct PIDs: ${first.body.pid !== second.body.pid}`);
    console.log(`Other owner / missing credential: ${crossOwner.status}/${missing.status}`);

    await stopChild(alpha);
    alpha = await startChild('replica.mjs', { STORE_PORT: String(store.port), REPLICA_ID: 'alpha-new' });
    const afterRestart = await request(alpha);
    console.log(`Owner after replica restart: ${afterRestart.status}; replacement PID: ${afterRestart.body.pid !== first.body.pid}`);

    await stopChild(store);
    const unavailable = await request(bravo);
    console.log(`Session dependency stopped: ${unavailable.status}`);
    if ([first.status, second.status, crossOwner.status, missing.status, afterRestart.status, unavailable.status].join(',') !== '200,200,404,401,200,503') {
      throw new Error('Unexpected session routing result');
    }
    if (first.body.pid === second.body.pid || first.body.pid === afterRestart.body.pid) {
      throw new Error('Processes were not independent');
    }
    return { first, second, crossOwner, missing, afterRestart, unavailable };
  } finally {
    await Promise.all([stopChild(alpha), stopChild(bravo), stopChild(store)]);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runExample();
}
