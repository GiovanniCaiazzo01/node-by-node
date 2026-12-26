# Lab — Keep recent ticket updates without keeping everything

You are building a small *in-process view* of recent support-desk ticket activity. A long-running event source publishes updates. Your view must stop growing and release what it owns when the view is closed. The history lives only in memory.

## Your task

Copy [starter.js](./starter.js) to `lab-answer.js` and implement:

```js
createTicketTimeline(bus, { maxEntries = 3, maxBytes = 96 } = {})
```

`bus` must be a Node.js `EventEmitter`. Options are integers with `1 <= maxEntries <= 100` and `1 <= maxBytes <= 4096`. Reject invalid configuration **before** subscribing: use `TypeError` for an invalid bus and `RangeError` for invalid limits.

Subscribe to `ticket:updated`. A valid update is an object `{ id, status, note }` where `id` is a nonempty string, `status` is `open`, `in_progress` or `resolved`, and `note` is a string. Ignore malformed notifications without throwing from the event handler. Assume the event source is trusted: this lab does not implement a limit on the size of an input before it reaches your handler.

Keep copies of the three fields in **arrival order**. Do not retain the original object. Count the UTF-8 byte size of each `note` with `Buffer.byteLength(note, 'utf8')`. If one note alone exceeds `maxBytes`, skip that update without disturbing existing history. Otherwise, append it and evict the **oldest** updates until both the entry cap and total note-byte cap hold. The byte cap covers notes only, not the complete object overhead.

Return an object with these methods:

- `snapshot()` returns a new array of new `{ id, status, note }` objects; callers must not be able to modify internal history through the returned objects.
- `stats()` returns `{ entries, noteBytes, closed }`, using the currently retained values and a boolean.
- `stop()` removes only **your own** listener, clears the history and byte counter, sets `closed: true`, and does nothing on repeated calls. After stop, keep the history empty, including when an earlier listener called `stop()` during the current emission.

You may assume the application calls `stop()` when it owns the timeline's end of life. Do not change or remove other listeners on the emitter.

## Reproduce the checks

```sh
cd chapters/20-memory-garbage-collection-and-lifecycle-basics
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js
node check.mjs ./lab-answer.js
npm test
```

The checker tests eviction, oversized messages, bad input, snapshot isolation and cleanup. The starter fails several checks until you complete it.

When all checks pass, compare your design with the [explained solution](./solution.md) and [reference source](./solution.js). Why is it insufficient to call GC manually when the event bus still holds your listener? What does a note-byte cap *not* measure?
