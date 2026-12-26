# Lab — Watch one ticket, then clean up

A support-desk status display is interested in updates to **ticket 42**, not every ticket on an event bus. Implement a subscription helper that stops listening when the display closes. Avoid retaining callbacks after the display is gone.

Copy [starter.js](./starter.js) to `lab-answer.js`. Export:

```js
export function watchTicket(emitter, ticketId, handlers, { once = false } = {}) {
  // Return an unsubscribe function.
}
```

## Contract

- Use built-in `node:events` APIs. `emitter` must be an `EventEmitter`; otherwise throw `TypeError` before registering anything.
- `ticketId` must be a positive safe integer; otherwise throw `RangeError`. `handlers` must have two functions, `onUpdate` and `onError`; otherwise throw `TypeError`. `once` must be a boolean; otherwise throw `TypeError`.
- Register a listener for `'ticket:updated'`. When the event payload has an `id` strictly equal to `ticketId`, call `handlers.onUpdate(ticket)` with the **original object**. Ignore other IDs.
- Register a listener for `'error'` and forward the original error to `handlers.onError(error)` while subscribed.
- Return a `stop()` function that removes **both of your registrations**, does not remove anyone else's listeners, and can be called repeatedly without changing the result.
- If `once: true`, react to the **first matching ticket update only**. Unrelated tickets must not consume the one-time subscription. Detach both listeners **before** calling `onUpdate`, because that callback could synchronously emit the same event again. Calling the returned `stop()` afterward must still be safe.
- Do not catch and hide exceptions thrown by handlers; do not create timers or asynchronous tasks for this exercise.

For example:

```js
import { EventEmitter } from 'node:events';
import { watchTicket } from './lab-answer.js';

const bus = new EventEmitter();
const stop = watchTicket(bus, 42, {
  onUpdate: (ticket) => console.log(ticket.status),
  onError: (err) => console.error(err.message),
}, { once: true });
bus.emit('ticket:updated', { id: 7, status: 'open' });   // ignored
bus.emit('ticket:updated', { id: 42, status: 'resolved' }); // prints resolved
bus.emit('ticket:updated', { id: 42, status: 'open' });    // ignored
stop(); // safe even though once already detached
```

## Check your work

```sh
cd chapters/14-eventemitter-and-event-lifecycles
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit your file.
node check.mjs ./lab-answer.js
npm test
```

The unfinished starter fails. Compare your approach with [solution.md](./solution.md) and [solution.js](./solution.js) after attempting the exercise.

Reflect: Why is `emitter.once('ticket:updated', handler)` not enough for *the next update of ticket 42*? Why would `removeAllListeners()` be the wrong cleanup method in shared code? Why does a stopped watcher no longer make future `'error'` emissions safe?
