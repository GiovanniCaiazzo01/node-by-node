# Explained solution — own your references

The reference implementation is [solution.js](./solution.js). Try the [lab](./lab.md) before opening the source. The goal is to make the timeline's **retained state and lifetime explicit**.

## 1. Validate before subscribing

`createTicketTimeline` checks for a real `EventEmitter` and for integer limits within the exercise ranges. If setup fails, no listener is registered. The upper bounds prevent an accidentally unlimited configuration.

## 2. Copy and evict

The event handler accepts only local ticket updates with a string ID, a known status and a string note. It retains **new objects of scalar fields**, rather than the entire input object (which might have more properties). This matters because a retained object can itself refer to more memory. The handler skips malformed input without throwing through `emit()`.

For a valid note we calculate `Buffer.byteLength(note, 'utf8')`. This is intentionally different from `note.length`: the string `猫` has one UTF-16 code unit but occupies three UTF-8 bytes. If the note does not fit on its own, we leave the existing timeline untouched. Otherwise, add the update and evict the oldest entries while either limit is exceeded. We subtract each removed note's byte length from a running `noteBytes` counter.

The chosen array and `shift()` make the logic easy to read. For a much larger bounded history, a ring buffer or queue could reduce per-eviction work. With at most 100 entries it makes no practical difference.

## 3. Release the owner

The timeline subscribes using a **named** `onUpdate` function. `stop()` calls `off()` with that same function, then drops its retained entries. The `closed` flag makes the operation safe to repeat. It also prevents `onUpdate` from recording a new entry if an earlier listener calls `stop()` during the same emission. Node.js can still call a listener removed while that emission is in progress. [Node.js listener removal](https://nodejs.org/api/events.html#emitterremovelistenereventname-listener).

`snapshot()` returns new objects. A caller can hold its own snapshot even after `stop()`; our timeline cannot dispose of references owned by someone else. In contrast, mutating the snapshot cannot change the timeline's internal data.

## 4. What the tests check

Run `npm test` for the reference, or `node check.mjs ./lab-answer.js` for your own copy. The checker tests deterministic **observable behavior**: the maximum entry count, Unicode note-byte accounting, evictions, isolated snapshots, validation and cleanup. It does not assert a fixed `heapUsed` or `rss` value because GC and allocator scheduling vary across runs.

An alternative is to store updates in a database and fetch only the latest few when needed. The history would then survive a restart, at the cost of a query and a new way to fail.
