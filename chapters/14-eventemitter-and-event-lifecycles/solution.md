# Explained solution — A subscription has a beginning and an end

The [reference implementation](./solution.js) treats event registration like a small resource that needs cleanup. It starts by validating every argument, **before** attaching either listener. This avoids leaving a half-created subscription behind when a caller makes a mistake.

## Use named functions so they can be removed

`EventEmitter.off()` needs the original function reference. We declare `handleUpdate` and `handleError` inside `watchTicket`, then register both using `on()`. The returned `stop()` closes over those same functions and removes only those two registrations.

The `active` flag makes `stop()` **idempotent**: calling it a second time does nothing. Avoid `removeAllListeners()`. A shared emitter can have other subscribers that still need their events.

## Filter before spending the one-time subscription

A plain `emitter.once('ticket:updated', handler)` would fire on the next update **for any ticket**. Instead, the solution checks `ticket?.id !== ticketId` and returns when there is no match. This preserves the subscription until the intended ticket changes.

For `once: true`, the solution calls `stop()` *before* `handlers.onUpdate(ticket)`. Because `emit()` calls listeners synchronously, user code may immediately call `emit()` again. If cleanup happened after the callback, a one-time listener could run twice through this **reentrant** call. Detaching first prevents that particular mistake.

## Handle errors without pretending they disappear

`handleError` passes the original error to `handlers.onError`. A registered `'error'` listener prevents Node.js's unhandled-`'error'` behavior **while it is registered**. If the last watcher stops, the emitter has no such listener unless its owner provides one. Whoever owns the emitter needs a permanent error listener of its own.

The helper does not wrap `onUpdate` or `onError` in `try/catch`, so an exception reaches the `emit()` caller instead of disappearing. An `async` handler would need its own error handling, because `emit()` does not await the Promise it returns.

## Verify and compare

Run `npm test` to check the reference and `node check.mjs ./lab-answer.js` to test your own implementation. The tests inspect listener counts before and after cleanup, ensure multiple independent watchers coexist, and trigger an update **inside the first update's callback**. This makes a lifecycle bug visible without any timing-dependent sleeps.
