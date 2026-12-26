# 20. Memory, garbage collection and lifecycle basics

A support-desk process stays online while tickets are updated all day. Each update is small, yet the process may keep more and more memory. **How can we tell whether memory is still needed, and how do we stop keeping objects after their work is done?**

In [Chapter 14](../14-eventemitter-and-event-lifecycles/README.md), a listener stayed registered until it was removed. That detail matters for memory too: a long-lived object can keep a reference to a listener, and the listener can keep other objects reachable. This chapter is about **what the program retains**.

## 20.1 What is still reachable?

When JavaScript creates an object, V8 places its managed data in memory. The **heap** is a region used for objects and other dynamically allocated JavaScript values. **Garbage collection (GC)** finds memory that is no longer reachable from the program's live references and can reclaim it. You do not usually call a function to free each JavaScript object.

A `Map` that keeps every processed ticket is still a live reference. The collector cannot know that the business no longer needs those entries. Similarly, an `EventEmitter` retains its listeners, and a listener's closure can retain the data it refers to. A **memory leak** here means data stays reachable even though the application no longer needs it. GC is working as designed; the retention policy is wrong.

```js
const history = [];
function onTicket(ticket) {
  history.push(ticket); // the array can grow with every update
}
```

This array never shrinks, so the process eventually runs out of memory. For a temporary view, decide **how long** the entries should live and **how much** data you will retain.

## 20.2 Heap memory is not the whole process

Node exposes a useful snapshot through [`process.memoryUsage()`](https://nodejs.org/api/process.html#processmemoryusage). The values are measured in **bytes**.

| Field | What it describes |
| --- | --- |
| `heapUsed` | Memory currently used in V8's heap. |
| `heapTotal` | Memory allocated for the V8 heap. |
| `rss` | **Resident set size:** process pages resident in physical memory, including more than the JavaScript heap. |
| `external` | Memory used by C++ objects tied to JavaScript objects. |
| `arrayBuffers` | ArrayBuffer/SharedArrayBuffer memory, including Node.js Buffers; already included in `external`. |

Do **not** add these five fields together: some overlap. `Buffer` data can increase memory outside the JavaScript heap, even when `heapUsed` barely changes. A Worker changes the picture too: `rss` is process-wide, while the other fields are for the calling thread.

Read [example.js](./example.js), then run:

```sh
cd chapters/20-memory-garbage-collection-and-lifecycle-basics
npm start
```

The stable parts of the output are:

```text
Retained tickets: T-2, T-3
Retained note bytes: 10
Memory fields available: true
Current RSS bytes (one sample): <a number that varies>
Listeners after stop: 0
```

One sample tells you almost nothing. RSS can stay high after objects become collectible because the allocator/runtime may keep memory reserved. A higher RSS reading alone does not prove that live JavaScript objects are growing. Collection can occur at different times, and other allocations happen between samples.

## 20.3 Fix ownership before tuning GC

Our support-desk timeline needs to show recent ticket updates, not every update since the server started. We set two **application limits**: up to two entries and at most twelve UTF-8 note bytes in the example.

The [reference implementation](./solution.js) listens for `ticket:updated`. For each valid update, it copies the three string fields (`id`, `status`, `note`) rather than keeping the entire producer object. It evicts the oldest entries until both limits are respected. One update larger than the byte budget is ignored; it does not erase the existing history. The limits count entries and note bytes, not the full in-memory size of the objects. The `id` is not limited at all, so this design assumes a trusted, local event source.

Just as important, the returned `stop()` method removes **only its own** listener and clears its stored history. It is safe to call twice. The caller must decide when the timeline's lifetime ends:

```js
const timeline = createTicketTimeline(bus, { maxEntries: 2, maxBytes: 12 });
// ... receive updates while this view is needed ...
timeline.stop(); // detach and discard retained history
```

Stopping a timeline does **not** guarantee an immediate drop in `rss`, nor does it force GC. It removes the timeline's own references, so unused entries may become collectible if nobody else refers to them. A caller holding an earlier `snapshot()` still owns that copy. In this example, `snapshot()` returns new objects so a caller cannot mutate the timeline's internal entries.

## 20.4 A sensible way to investigate growth

First, observe **the same operation under a repeatable workload**. Record elapsed time, ticket count, listener count, retained entry count and process memory samples at several points. Distinguish an initial warm-up from sustained growth. Do not treat one `heapUsed` reading as a final verdict.

Next, inspect references. Ask which Maps, arrays, event listeners, timers or queues might still own the data. Check expected lifetimes and limits. If evidence points to a heap retention problem, Node supports **heap snapshots** for inspecting references and comparing two points in time. Creating a snapshot pauses main-thread work and can consume substantial extra memory; it may crash an already stressed process. Use a safe, disposable environment when learning.

For a closer view of collector activity, the diagnostic command `node --trace-gc example.js` may print GC events. It does not promise that this small program will trigger a collection. The trace format and number of events vary. The command does not establish a memory leak by itself.

Raising `--max-old-space-size` or forcing a collection does not fix a leak; it only delays the crash. Our tests therefore check ownership and bounds, not memory totals.

## 20.5 Practice: a bounded ticket timeline

Complete the [laboratory](./lab.md) using [starter.js](./starter.js). Implement a bounded in-memory listener with an explicit end to its lifetime. Work from the acceptance criteria before opening the [explained solution](./solution.md).

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement lab-answer.js, then run:
node check.mjs ./lab-answer.js
npm test                    # separately checks the reference solution
```

**Recap:** the collector frees what is unreachable; deciding what stays reachable is your job. Put a limit on every long-lived collection and detach temporary listeners. Suspect a leak when memory keeps growing under a steady workload, not because of one high reading.

[Previous chapter](../19-child-processes-and-ipc/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../21-http-requests-and-responses/README.md)

## Further reading

- [Understanding and tuning memory](https://nodejs.org/learn/diagnostics/memory/understanding-and-tuning-memory): how V8 divides the heap
- [`process.memoryUsage()`](https://nodejs.org/api/process.html#processmemoryusage): exact meaning of each field
- [Using heap snapshots](https://nodejs.org/learn/diagnostics/memory/using-heap-snapshot): capturing and comparing snapshots
- [Tracing garbage collection](https://nodejs.org/learn/diagnostics/memory/using-gc-traces): reading `--trace-gc` output

[Verification record](../../docs/verification/20-memory-garbage-collection-and-lifecycle-basics.md)
