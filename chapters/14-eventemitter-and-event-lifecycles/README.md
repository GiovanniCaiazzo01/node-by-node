# 14. EventEmitter and event lifecycles

A support-desk worker changes a ticket's status. Two parts of the program want to hear about it: one updates a local view, and another writes a log. How can the worker announce the change **without calling every interested function itself**? And what happens when one interested part goes away?

Node.js uses **events** for this kind of notification. An `EventEmitter` holds named groups of **listeners** (functions to call when an event occurs). This chapter teaches how listeners begin, run and end their lifetime. It builds on [callbacks](../06-callbacks-and-error-first-apis/README.md) and [scheduling](../08-the-event-loop-and-timers/README.md).

## 14.1 Register, emit, then continue

The event name and the object it carries are ours to choose. Here we use `ticket:updated`.

```js
import { EventEmitter } from 'node:events';

const bus = new EventEmitter();
bus.on('ticket:updated', (ticket) => console.log(ticket.status));
console.log('before');
bus.emit('ticket:updated', { id: 42, status: 'resolved' });
console.log('after');
// before, resolved, after (on separate lines)
```

`on(name, listener)` registers a listener. `emit(name, value)` calls the listeners already registered for that name, **synchronously in registration order**. `emit()` returns a boolean indicating whether the event had any listeners; it does not return the listeners' results. If a listener does expensive synchronous work, it delays the caller of `emit()` too.

Run the complete [example](./example.js):

```sh
cd chapters/14-eventemitter-and-event-lifecycles
npm start
```

Expected output:

```text
Before update
Ticket #42 -> resolved
After update
Issue: feed unavailable
Remaining update listeners: 0
Remaining error listeners: 0
```

The first event concerns ticket 7 and is ignored by our watcher for ticket 42. Notice that the ticket message appears **before** `After update`: listeners run during the call to `emit()`, not in a later event-loop phase.

## 14.2 Listener lifetime is your responsibility

`on()` leaves a listener registered until you remove it. A short-lived request that subscribes to a long-lived emitter and never unsubscribes can retain old callbacks and the values they reference. `off(name, sameFunction)` removes one registration. The **same function reference** matters:

```js
const handler = (ticket) => console.log(ticket.id);
bus.on('ticket:updated', handler);
bus.off('ticket:updated', handler);
```

If a listener should react to just the next event of that name, use `once(name, handler)`. Node.js removes that registration before calling it. But `once('ticket:updated', ...)` consumes the **next ticket update, even if it belongs to another ticket**. To act once on *ticket 42*, our [solution](./solution.js) registers a normal listener, filters by ID, and detaches itself on the first match. It detaches **before** calling user code because that code could immediately emit another event.

Our `watchTicket(bus, ticketId, handlers, { once })` helper returns a `stop()` function. Calling `stop()` removes both the ticket-update listener and the error listener; calling it again does nothing. The subscription lasts until `stop()`, or until the first matching update when `once: true`. The helper does not own the emitter, so it must leave other subscribers alone.

A `MaxListenersExceededWarning` is a hint, not proof of a leak. By default it appears when one event name has more than 10 listeners. Raising the limit hides the warning but does not fix forgotten subscriptions. Inspect `listenerCount(name)` when diagnosing subscriptions.

## 14.3 The special `error` event

Most event names are just names. `'error'` is different for `EventEmitter`: emitting it with no regular `'error'` listener **throws**. If uncaught, it can terminate the process. Attach a meaningful error handler before starting an emitter that may report errors.

```js
const bus = new EventEmitter();
bus.on('error', (error) => console.error(error.message));
bus.emit('error', new Error('feed unavailable')); // handled
```

Errors thrown inside your own listeners are a separate matter. If a synchronous listener throws, the exception propagates out of `emit()` to whoever called it; it does not become an `'error'` event.

`emit()` also ignores the Promise returned by an `async` listener. If that Promise rejects, you get an unhandled rejection, which terminates the process by default. Catch errors inside the async listener, or create the emitter with [`captureRejections: true`](https://nodejs.org/api/events.html#capture-rejections-of-promises), which routes those rejections to `'error'`.

Our helper forwards `'error'` notifications to the provided `onError` callback **while subscribed**. When the last watcher stops, the emitter may again have no error listener, and the next error throws. In a real program, whoever owns the emitter should attach a permanent error listener rather than rely on temporary observers. A listener on `errorMonitor` can log errors, but it does **not** count as handling them.

## 14.4 Practice: subscribe without leaving listeners behind

Complete [the lab](./lab.md) by implementing `watchTicket` in your own copy of [starter.js](./starter.js). It filters updates by ticket ID, forwards errors, supports an optional one-time subscription and returns an idempotent `stop()` function. The separate [explained solution](./solution.md) shows why removing registrations in the right order matters.

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement lab-answer.js, then:
node check.mjs ./lab-answer.js
npm test                       # checks the reference implementation
node check.mjs ./solution.js
```

The checker includes the surprising case where a listener emits the same event **while it is handling it**.

**Recap:** `emit()` is a synchronous function call to every registered listener. It does not queue, persist or retry anything. Every temporary subscription needs a cleanup path, and every emitter that can report errors needs an `'error'` listener for as long as it lives.

[Previous chapter](../13-buffers-bytes-and-text-encoding/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../15-streams-and-backpressure/README.md)

## Further reading

- [Events API](https://nodejs.org/api/events.html): `on`, `once`, `off`, `errorMonitor`, listener limits and `captureRejections`

[Verification record](../../docs/verification/14-eventemitter-and-event-lifecycles.md)
