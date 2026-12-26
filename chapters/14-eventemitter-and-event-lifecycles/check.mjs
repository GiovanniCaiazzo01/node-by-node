import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter, errorMonitor } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const moduleFile = resolve(process.argv[2] ?? resolve(here, 'solution.js'));
const { watchTicket } = await import(pathToFileURL(moduleFile).href);

function watch(bus, id = 42, callbacks = {}) {
  const updates = [];
  const errors = [];
  const stop = watchTicket(bus, id, {
    onUpdate: (ticket) => { updates.push(ticket); callbacks.onUpdate?.(ticket); },
    onError: (error) => { errors.push(error); callbacks.onError?.(error); },
  }, callbacks.options);
  return { updates, errors, stop };
}

test('subscribe to only the matching ticket and preserve event object', () => {
  const bus = new EventEmitter();
  const w = watch(bus);
  const ticket = { id: 42, status: 'resolved' };
  bus.emit('ticket:updated', { id: 12, status: 'open' });
  bus.emit('ticket:updated', { id: '42', status: 'open' });
  bus.emit('ticket:updated', ticket);
  assert.deepEqual(w.updates, [ticket]);
  assert.equal(w.updates[0], ticket);
  w.stop();
});

test('emit calls listeners synchronously, in registration order', () => {
  const bus = new EventEmitter();
  const order = [];
  const first = watch(bus, 42, { onUpdate: () => order.push('first') });
  const second = watch(bus, 42, { onUpdate: () => order.push('second') });
  order.push('before');
  assert.equal(bus.emit('ticket:updated', { id: 42 }), true);
  order.push('after');
  assert.deepEqual(order, ['before', 'first', 'second', 'after']);
  first.stop(); second.stop();
});

test('dispose removes both listeners and stops later notifications', () => {
  const bus = new EventEmitter();
  const w = watch(bus);
  assert.equal(bus.listenerCount('ticket:updated'), 1);
  assert.equal(bus.listenerCount('error'), 1);
  w.stop();
  assert.equal(bus.listenerCount('ticket:updated'), 0);
  assert.equal(bus.listenerCount('error'), 0);
  bus.emit('ticket:updated', { id: 42 });
  assert.equal(w.updates.length, 0);
});

test('dispose is idempotent and does not remove other watchers', () => {
  const bus = new EventEmitter();
  const a = watch(bus);
  const b = watch(bus);
  a.stop(); a.stop();
  assert.equal(bus.listenerCount('ticket:updated'), 1);
  assert.equal(bus.listenerCount('error'), 1);
  bus.emit('ticket:updated', { id: 42 });
  assert.equal(a.updates.length, 0);
  assert.equal(b.updates.length, 1);
  b.stop();
});

test('once ignores other IDs, then detaches after first matching update', () => {
  const bus = new EventEmitter();
  const w = watch(bus, 42, { options: { once: true } });
  bus.emit('ticket:updated', { id: 3 });
  assert.equal(bus.listenerCount('ticket:updated'), 1);
  bus.emit('ticket:updated', { id: 42 });
  bus.emit('ticket:updated', { id: 42 });
  assert.equal(w.updates.length, 1);
  assert.equal(bus.listenerCount('ticket:updated'), 0);
  assert.equal(bus.listenerCount('error'), 0);
  w.stop();
});

test('once detaches before calling a reentrant update callback', () => {
  const bus = new EventEmitter();
  const w = watch(bus, 42, {
    options: { once: true },
    onUpdate: () => bus.emit('ticket:updated', { id: 42 }),
  });
  bus.emit('ticket:updated', { id: 42 });
  assert.equal(w.updates.length, 1);
  assert.equal(bus.listenerCount('ticket:updated'), 0);
});

test('onError receives the same error without suppressing unrelated events', () => {
  const bus = new EventEmitter();
  const w = watch(bus);
  const error = new Error('source disconnected');
  assert.equal(bus.emit('error', error), true);
  assert.equal(w.errors.length, 1);
  assert.equal(w.errors[0], error, 'forward the original error object');
  w.stop();
});

test('no regular error listener means emit(error) throws', () => {
  const bus = new EventEmitter();
  const observed = [];
  bus.on(errorMonitor, (err) => observed.push(err));
  const failure = new Error('unhandled');
  assert.throws(() => bus.emit('error', failure), (err) => err === failure);
  assert.deepEqual(observed, [failure]);
});

test('handler throws synchronously rather than turning into an error event', () => {
  const bus = new EventEmitter();
  const failure = new Error('bad listener');
  const w = watch(bus, 42, { onUpdate: () => { throw failure; } });
  assert.throws(() => bus.emit('ticket:updated', { id: 42 }), (err) => err === failure);
  assert.equal(w.errors.length, 0);
  w.stop();
});

test('invalid parameters reject before registration', () => {
  const bus = new EventEmitter();
  const callbacks = { onUpdate() {}, onError() {} };
  assert.throws(() => watchTicket({}, 42, callbacks), TypeError);
  for (const id of [0, -1, 1.2, Number.MAX_SAFE_INTEGER + 1, '42']) {
    assert.throws(() => watchTicket(bus, id, callbacks), RangeError);
  }
  for (const handlers of [null, {}, { onUpdate() {} }, { onError() {} }]) {
    assert.throws(() => watchTicket(bus, 42, handlers), TypeError);
  }
  assert.throws(() => watchTicket(bus, 42, callbacks, { once: 'yes' }), TypeError);
  assert.equal(bus.listenerCount('ticket:updated'), 0);
  assert.equal(bus.listenerCount('error'), 0);
});

test('example output and listener cleanup', () => {
  const stdout = execFileSync(process.execPath, [resolve(here, 'example.js')], { encoding: 'utf8' });
  assert.equal(stdout.trim(), [
    'Before update',
    'Ticket #42 -> resolved',
    'After update',
    'Issue: feed unavailable',
    'Remaining update listeners: 0',
    'Remaining error listeners: 0',
  ].join('\n'));
});
