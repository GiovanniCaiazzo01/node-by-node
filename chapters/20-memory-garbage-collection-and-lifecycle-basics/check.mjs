import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';

const target = process.argv[2] ?? './solution.js';
if (!target.startsWith('./') || !target.endsWith('.js')) {
  throw new Error('Pass a trusted local .js module, for example ./solution.js');
}
const { createTicketTimeline } = await import(new URL(target, import.meta.url));

const update = (id, note = 'ok', status = 'open') => ({ id, note, status });
function setup(options) {
  const bus = new EventEmitter();
  const timeline = createTicketTimeline(bus, options);
  return { bus, timeline, send: (value) => bus.emit('ticket:updated', value) };
}

test('begins with empty state and registers exactly one listener', () => {
  const { bus, timeline } = setup();
  assert.equal(bus.listenerCount('ticket:updated'), 1);
  assert.deepEqual(timeline.snapshot(), []);
  assert.deepEqual(timeline.stats(), { entries: 0, noteBytes: 0, closed: false });
  timeline.stop();
});

test('retains updates in arrival order', () => {
  const { timeline, send } = setup();
  send(update('T-1')); send(update('T-2'));
  assert.deepEqual(timeline.snapshot().map((value) => value.id), ['T-1', 'T-2']);
  timeline.stop();
});

test('evicts oldest updates at the entry limit', () => {
  const { timeline, send } = setup({ maxEntries: 2, maxBytes: 100 });
  for (const id of ['T-1', 'T-2', 'T-3']) send(update(id));
  assert.deepEqual(timeline.snapshot().map((value) => value.id), ['T-2', 'T-3']);
  assert.equal(timeline.stats().entries, 2);
  timeline.stop();
});

test('evicts by UTF-8 note bytes, not JavaScript string length', () => {
  const { timeline, send } = setup({ maxEntries: 10, maxBytes: 6 });
  send(update('T-1', 'éé')); // 4 bytes
  send(update('T-2', '猫')); // 3 bytes
  assert.deepEqual(timeline.snapshot().map((value) => value.id), ['T-2']);
  assert.equal(timeline.stats().noteBytes, 3);
  timeline.stop();
});

test('skips an oversized notification rather than clearing valid history', () => {
  const { timeline, send } = setup({ maxEntries: 3, maxBytes: 4 });
  send(update('T-1', 'ok'));
  send(update('T-2', 'abcde'));
  assert.deepEqual(timeline.snapshot(), [update('T-1')]);
  timeline.stop();
});

test('ignores malformed updates without throwing from the publisher', () => {
  const { timeline, send } = setup();
  for (const value of [null, [], 1, {}, update('', 'x'), update('T-1', 42), update('T-2', 'x', 'bogus')]) {
    assert.doesNotThrow(() => send(value));
  }
  assert.equal(timeline.stats().entries, 0);
  timeline.stop();
});

test('copies fields and does not retain the original update object', () => {
  const { timeline, send } = setup();
  const original = update('T-1', 'first');
  send(original);
  original.note = 'changed';
  assert.deepEqual(timeline.snapshot(), [update('T-1', 'first')]);
  timeline.stop();
});

test('returns fresh snapshots that cannot mutate internal entries', () => {
  const { timeline, send } = setup();
  send(update('T-1'));
  const first = timeline.snapshot();
  first[0].note = 'mutated'; first.push(update('T-999'));
  assert.deepEqual(timeline.snapshot(), [update('T-1')]);
  timeline.stop();
});

test('does not remove unrelated subscribers', () => {
  const bus = new EventEmitter();
  let calls = 0;
  const other = () => { calls++; };
  bus.on('ticket:updated', other);
  const timeline = createTicketTimeline(bus);
  timeline.stop();
  bus.emit('ticket:updated', update('T-1'));
  assert.equal(calls, 1);
  assert.equal(bus.listenerCount('ticket:updated'), 1);
  bus.off('ticket:updated', other);
});

test('stop clears history, detaches and prevents future retention', () => {
  const { bus, timeline, send } = setup();
  send(update('T-1'));
  timeline.stop();
  send(update('T-2'));
  assert.equal(bus.listenerCount('ticket:updated'), 0);
  assert.deepEqual(timeline.snapshot(), []);
  assert.deepEqual(timeline.stats(), { entries: 0, noteBytes: 0, closed: true });
});

test('stop during an emission prevents the pending listener from keeping the update', () => {
  const bus = new EventEmitter();
  bus.on('ticket:updated', () => timeline.stop());
  const timeline = createTicketTimeline(bus);

  bus.emit('ticket:updated', update('T-1'));
  assert.equal(bus.listenerCount('ticket:updated'), 1, 'the other listener stays subscribed');
  assert.deepEqual(timeline.snapshot(), []);
  assert.deepEqual(timeline.stats(), { entries: 0, noteBytes: 0, closed: true });
});

test('stop is idempotent', () => {
  const { bus, timeline } = setup();
  timeline.stop(); timeline.stop();
  assert.equal(bus.listenerCount('ticket:updated'), 0);
  assert.equal(timeline.stats().closed, true);
});

test('rejects bad setup before attaching listeners', () => {
  for (const options of [{ maxEntries: 0 }, { maxEntries: 1.5 }, { maxEntries: 101 },
    { maxBytes: 0 }, { maxBytes: 4097 }, { maxBytes: Infinity }]) {
    const bus = new EventEmitter();
    assert.throws(() => createTicketTimeline(bus, options), RangeError);
    assert.equal(bus.listenerCount('ticket:updated'), 0);
  }
  assert.throws(() => createTicketTimeline({}), TypeError);
});

test('live example runs and performs cleanup', () => {
  const run = spawnSync(process.execPath, ['example.js'], { cwd: new URL('.', import.meta.url), encoding: 'utf8', timeout: 5000 });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Retained tickets: T-2, T-3/);
  assert.match(run.stdout, /Retained note bytes: 10/);
  assert.match(run.stdout, /Memory fields available: true/);
  assert.match(run.stdout, /Listeners after stop: 0/);
});
