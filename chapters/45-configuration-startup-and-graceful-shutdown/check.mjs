import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createShutdown } from './shutdown.mjs';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs') ||
    !existsSync(resolve(process.argv[2]))) {
  console.error('Usage: node check.mjs solution.mjs');
  process.exitCode = 2;
} else {
  try {
    const { buildService } = await import(pathToFileURL(resolve(process.argv[2])).href);
    assert.equal(typeof buildService, 'function');

    for (let run = 1; run <= 2; run++) {
      const events = [];
      const started = Promise.withResolvers();
      const released = Promise.withResolvers();
      let shuttingDown = false;
      const resource = {
        beats: run,
        async close() {
          events.push('close started');
          started.resolve();
          if (shuttingDown) await released.promise;
          events.push('close finished');
        }
      };
      const { app, markUnready } = buildService({ resource });
      let closing;
      try {
        await app.ready();
        const live = await app.inject({ method: 'GET', url: '/live' });
        assert.equal(live.statusCode, 200);
        assert.deepEqual(live.json(), { alive: true });
        const before = await app.inject({ method: 'GET', url: '/ready' });
        assert.equal(before.statusCode, 200);
        assert.deepEqual(before.json(), { ready: true });
        const ping = await app.inject({ method: 'GET', url: '/desk/ping' });
        assert.equal(ping.statusCode, 200);
        assert.deepEqual(ping.json(), { beats: run });

        markUnready();
        const after = await app.inject({ method: 'GET', url: '/ready' });
        assert.equal(after.statusCode, 503, 'readiness must go red before close');
        assert.deepEqual(after.json(), { ready: false });
        assert.equal((await app.inject({ method: 'GET', url: '/live' })).statusCode, 200);
        assert.deepEqual(events, [], 'the resource must stay open until shutdown');

        const stop = createShutdown({ markUnready, close: () => app.close() });
        shuttingDown = true;
        closing = stop();
        assert.strictEqual(closing, stop());
        let settled = false;
        void closing.then(() => { settled = true; }, () => { settled = true; });
        await Promise.race([started.promise, closing]);
        assert.deepEqual(events, ['close started'], 'app.close() must start closing the resource');
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(settled, false, 'app.close() must await resource.close()');
        released.resolve();
        await closing;
        assert.deepEqual(events, ['close started', 'close finished'], 'onClose must release the resource exactly once');
      } finally {
        released.resolve();
        await (closing ?? app.close()).catch(() => {});
      }
    }
    console.log('PASS: readiness, liveness, close hook, isolation and idempotent shutdown');
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
