import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { keysFor } from './keyspace.mjs';

const candidate = process.argv[2]?.replace(/^\.\//, '');
if (process.argv.length > 3 || (candidate !== undefined &&
    (!/^[a-z][a-z0-9-]*\.mjs$/.test(candidate) || candidate === 'check.mjs'))) {
  console.error('Usage: node check.mjs [trusted-local-answer.mjs]');
  process.exit(2);
}

const answerPath = candidate ? new URL(`./${candidate}`, import.meta.url) : null;
if (answerPath) {
  const answerFile = await stat(answerPath).catch(() => null);
  if (!answerFile?.isFile()) {
    console.error('SETUP: provide an existing .mjs answer file in this chapter');
    process.exit(2);
  }
}

let connected = false;
try {
  const { withRedis } = await import('./client.mjs');
  const { runExample } = await import('./example.mjs');
  await withRedis(async (client) => {
    connected = true;
    const keys = keysFor();
    try {
      const result = await runExample(client, keys);
      assert.equal(result.notice, 'Scheduled maintenance');
      assert.equal(result.ticket.status, 'open');
      assert.deepEqual(result.tags, ['login', 'urgent']);
      assert.ok(result.ttl > 0 && result.ttl <= 90);
      for (const key of [keys.ticket, keys.tags]) {
        const ttl = await client.ttl(key);
        assert.ok(ttl > 0 && ttl <= 90, 'every temporary view needs a TTL');
      }
      await assert.rejects(client.get(keys.ticket), /WRONGTYPE/);

      if (answerPath) {
        const { storeTicketView } = await import(answerPath.href);
        assert.equal(typeof storeTicketView, 'function', 'export storeTicketView(client, key, ticket)');
        const expected = { title: 'Reset password', status: 'open' };
        const view = await storeTicketView(client, keys.lab, { ...expected });
        assert.deepEqual({ ...view }, expected, 'return the ticket fields');
        assert.equal(await client.type(keys.lab), 'hash', 'store the ticket view as a Redis hash');
        assert.deepEqual({ ...await client.hGetAll(keys.lab) }, expected, 'store both ticket fields in Redis');
        const ttl = await client.ttl(keys.lab);
        assert.ok(ttl > 0 && ttl <= 60, 'lab ticket view must expire');
      }
    } finally {
      await client.del(Object.values(keys));
    }
  });
  console.log(candidate
    ? `PASS: ${candidate} preserved fields and installed TTL`
    : 'PASS: real Redis string, hash, set, TTL and wrong-type checks');
} catch (error) {
  console.error(connected ? `FAIL: ${error.message}` : 'SETUP: run npm ci and start the disposable Chapter 56 Redis server');
  process.exitCode = connected ? 1 : 2;
}
