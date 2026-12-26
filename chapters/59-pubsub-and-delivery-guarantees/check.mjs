import assert from 'node:assert/strict';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createMemoryPubSub } from './memory-pubsub.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const candidate = process.argv[2];
if (process.argv.length !== 3 || !candidate || !candidate.endsWith('.mjs')) {
  console.error('Usage: node check.mjs <candidate.mjs>');
  process.exit(2);
}
const path = resolve(directory, candidate);
if (!path.startsWith(directory + sep) || path === fileURLToPath(import.meta.url)) {
  console.error('Candidate must be a separate .mjs file in this chapter');
  process.exit(2);
}

try {
  const { createStatusFeed } = await import(pathToFileURL(path).href);
  assert.equal(typeof createStatusFeed, 'function', 'export createStatusFeed(bus)');
  const bus = createMemoryPubSub();
  let publications = 0;
  const feed = createStatusFeed({
    subscribe: bus.subscribe,
    publish(...args) {
      publications++;
      return bus.publish(...args);
    },
  });
  const owner7 = [], owner8 = [];
  const stop7 = feed.listen(7, (event) => owner7.push(event));
  feed.listen(8, (event) => owner8.push(event));
  const matched = feed.announce({ ownerId: 7, ticketId: 12, status: 'resolved', internalNote: 'private' });
  await bus.deliver();
  assert.deepEqual(owner8, [], 'An owner must not receive another owner\'s notification');
  assert.equal(matched, 1, 'only one owner should be subscribed');
  assert.deepEqual(owner7, [{ ticketId: 12, status: 'resolved' }], 'publish only public ticket fields');

  stop7();
  assert.equal(feed.announce({ ownerId: 7, ticketId: 13, status: 'open' }), 0,
    'offline recipients do not get a saved message');
  const reconnect = [];
  feed.listen(7, (event) => reconnect.push(event));
  await bus.deliver();
  assert.deepEqual(reconnect, [], 'reconnect must not replay missed events');

  const beforeInvalid = publications;
  assert.throws(() => feed.listen(0, () => {}), undefined, 'invalid listener owner must be rejected');
  assert.throws(() => feed.announce({ ownerId: 0, ticketId: 14, status: 'open' }), undefined, 'invalid event owner must be rejected');
  assert.throws(() => feed.announce({ ownerId: 7, ticketId: 0, status: 'open' }), undefined, 'invalid ticket ID must be rejected');
  assert.throws(() => feed.announce({ ownerId: 7, ticketId: 14, status: 'unknown' }), undefined, 'unknown status must be rejected');
  assert.equal(publications, beforeInvalid, 'invalid events must be rejected before publishing');
  console.log('PASS: owner isolation, public events, offline loss and input checks');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
