import test from 'node:test';
import assert from 'node:assert/strict';
import { createShutdown } from './shutdown.mjs';

test('marks unready immediately and closes once', async () => {
  const events = [];
  const shutdown = createShutdown({
    markUnready() { events.push('unready'); },
    async close() { events.push('close'); }
  });
  const first = shutdown();
  assert.deepEqual(events, ['unready']);
  const second = shutdown();
  assert.strictEqual(first, second);
  await Promise.all([first, second]);
  assert.deepEqual(events, ['unready', 'close']);
});

test('returns the same rejected shutdown to every caller', async () => {
  let attempts = 0;
  const shutdown = createShutdown({
    markUnready() {},
    close() { attempts++; throw new Error('close failed'); }
  });
  await assert.rejects(shutdown(), /close failed/);
  await assert.rejects(shutdown(), /close failed/);
  assert.equal(attempts, 1);
});

test('rejects broken callbacks at construction', () => {
  assert.throws(() => createShutdown({ close() {} }), /must be functions/);
});
