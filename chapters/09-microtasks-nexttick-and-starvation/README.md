# 9. Microtasks, nextTick and starvation

A support-desk service finishes reading a ticket and resolves a Promise. A timer is due at the same moment. The `.then()` callback runs first, every time. Why?

In [chapter 8](../08-the-event-loop-and-timers/README.md), we saw the event loop choose ready callbacks from its phases. Between those callbacks, Node.js runs another kind of deferred work. That step explains some surprising output, and how a process can freeze without any single slow function.

## 9.1 A microtask runs after the current JavaScript finishes

A **microtask** is a deferred function that runs as soon as the current JavaScript finishes, before the event loop moves on. A handler passed to `.then()` for an already fulfilled Promise runs as a microtask; it does not run in the middle of the current synchronous code. The global `queueMicrotask()` schedules a function in the same queue.

Compare these statements:

```js
console.log('first');
Promise.resolve().then(() => console.log('promise'));
queueMicrotask(() => console.log('queued'));
console.log('last synchronous line');
```

Their output is:

```text
first
last synchronous line
promise
queued
```

The two microtasks were scheduled in that order, so they run in that order after the current JavaScript finishes. Microtasks run on the same thread as everything else, so they do not make slow work faster.

## 9.2 `process.nextTick()` has a separate queue

Node.js also provides `process.nextTick()`. It schedules a callback in the **next-tick queue**, which is separate from the microtask queue. Despite its name, it does not wait for the next loop iteration: its callbacks run before the loop continues. The Node.js documentation now marks `process.nextTick()` as Legacy and recommends `queueMicrotask()` instead.

After each event-loop callback, Node.js empties both queues before running the next one:

```mermaid
flowchart TD
  A["Run one event-loop callback"] --> B["Drain the next-tick queue"]
  B --> C["Drain the microtask queue"]
  C --> D{"Both queues empty?"}
  D -- "no" --> B
  D -- "yes" --> A
```

The top level of a program has one surprise: the order depends on the module format. Run both files from this directory:

```sh
cd chapters/09-microtasks-nexttick-and-starvation
node order.cjs
node order.mjs
```

In [order.cjs](./order.cjs), a **CommonJS** entry point, the output is:

```text
script: start
script: end
nextTick: callback
promise: then
microtask: queued
timer: callback
```

In [order.mjs](./order.mjs), an **ECMAScript module (ESM)** entry point containing the *same statements*, the output is:

```text
script: start
script: end
promise: then
microtask: queued
nextTick: callback
timer: callback
```

Why the difference? A CommonJS script follows the diagram: when it finishes, next-tick callbacks run before microtasks. The top level of an ES module, however, is itself evaluated while Node.js is draining the microtask queue. Node.js finishes that drain, including the two callbacks we just added, before it returns to the next-tick queue. The module format matters only at the top level. Inside a timer or I/O callback, both formats follow the diagram. After an `await`, both behave like the module example, because the rest of the function runs as a microtask.

The timer prints last in both cases, because both queues empty before the loop reaches it.

## 9.3 Too many microtasks can starve the event loop

**Starvation** means ready work never gets a chance to run. A microtask can schedule another microtask, and Node.js keeps going until the queue is empty. An endless chain can therefore keep the event loop from reaching timers or I/O. Recursively scheduling `process.nextTick()` can cause a similar problem.

Run the [starvation example](./starvation.mjs), which stops after 500 microtasks:

```sh
node starvation.mjs
```

Expected output:

```text
script: scheduled work
microtasks: completed 500
timer: finally ran
```

The timer was scheduled first, but each microtask adds another before the queue empties, so the timer waits for all 500. Without the limit, it would never run, and neither would anything else in the process.

This is why a recursive `.then()` chain does not “give the event loop a break”. It keeps adding microtasks, and ticket reads and connections keep waiting.

## 9.4 Yield between small batches

To **yield** is to let the current work pause so the event loop can run other eligible callbacks. For a longer series of updates, `await setImmediate()` from `node:timers/promises` provides such a pause before the next batch. It schedules continuation through the event loop's **check phase**, rather than immediately adding another microtask in the same drain.

Our reference [solution.js](./solution.js) processes ticket IDs in groups. It awaits a `setImmediate()` before each group and awaits each update handler in order. As a result, callbacks scheduled between batches can run before the next group starts. The updates take slightly longer in total, and the rest of the process stays responsive.

Batch size is not a time budget: one slow handler can still block everything. The function also cannot be cancelled partway through. [Chapter 10](../10-cancellation-and-bounded-concurrency/README.md) covers cancellation and running a limited number of operations at once.

## 9.5 Practice

Implement [the lab](./lab.md) yourself, then compare it with the [explained solution](./solution.md). You will preserve ticket order while letting other callbacks run between batches.

```sh
npm start
npm test
node check.mjs ./solution.js
# After creating your own file:
node check.mjs ./lab-answer.js
```

**Recap:** Node.js empties the next-tick and microtask queues between event-loop callbacks. Refilling either one endlessly starves timers and I/O. To give other work a turn, split a long task into batches and yield with `setImmediate()`.

[Previous chapter](../08-the-event-loop-and-timers/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../10-cancellation-and-bounded-concurrency/README.md)

## Further reading

- [When to use `queueMicrotask()` vs. `process.nextTick()`](https://nodejs.org/api/process.html#when-to-use-queuemicrotask-vs-processnexttick): includes the CommonJS and ESM difference
- [The Node.js event loop](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick): `nextTick()` starvation and the phases
- [MDN microtask guide](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide)
- [`timersPromises.setImmediate()`](https://nodejs.org/api/timers.html#timerspromisessetimmediatevalue-options)

[Verification record](../../docs/verification/09-microtasks-nexttick-and-starvation.md)
