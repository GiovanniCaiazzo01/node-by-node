# 10. Cancellation and bounded concurrency

A support-desk import needs to check 2,000 tickets. Starting 2,000 requests together may overload a dependency. Waiting for each request before starting the next can waste time. What if a user closes the request halfway through?

We need two different controls: a **concurrency limit** to cap the number of in-flight operations, and a **cancellation signal** to tell unfinished operations that their results are no longer needed.

In [chapter 7](../07-promises-and-async-await/README.md), we started independent Promise operations together. In [chapter 9](../09-microtasks-nexttick-and-starvation/README.md), we yielded between sequential batches. Here we limit how many asynchronous handlers may be running at one time.

## 10.1 All at once, or one at a time

Compare these examples:

```js
// Starts every operation before waiting for any to finish.
const all = await Promise.all(ids.map((id) => checkTicket(id)));

// Starts the next operation only after the previous one finishes.
const oneByOne = [];
for (const id of ids) oneByOne.push(await checkTicket(id));
```

The first approach has no application-level limit: with 2,000 IDs it calls `checkTicket` 2,000 times at once. The second has at most one call running. If each check takes 50 ms, the whole import takes 100 seconds, most of it spent waiting.

**In-flight** means a handler has started but has not settled (fulfilled or rejected). A bounded worker pool keeps, for example, two handlers in flight. When one finishes, its worker claims the next unstarted ID. A “worker” here is just an async loop, not a thread.

Run the [example](./example.js):

```sh
cd chapters/10-cancellation-and-bounded-concurrency
npm start
```

Expected output:

```text
Updated in input order: #42, #17, #9, #5, #21
Highest in-flight count: 2
Canceled wait: AbortError
```

Five handlers finish, but no more than two are active at once. Each one waits on a short timer in place of a real request. The results follow input order even when handlers finish in a different order.

## 10.2 A signal is a request to stop, not a kill switch

An `AbortController` owns a `signal`. The caller can invoke `controller.abort(reason)` to mark that signal as aborted. Code accepting the signal decides *how* to stop. It can check `signal.aborted`, call `signal.throwIfAborted()`, or pass the signal to an API with documented cancellation support.

The Promise-based timer in `node:timers/promises` supports `{ signal }`:

```js
import { setTimeout as delay } from 'node:timers/promises';

const controller = new AbortController();
const pending = delay(100, 'finished', { signal: controller.signal });
controller.abort(new Error('request no longer needed'));
try {
  await pending;
} catch (error) {
  console.log(error.name); // AbortError (from the timer API)
}
```

The timer rejects with its own `AbortError` and puts the reason you passed to `abort()` in `error.cause`. Other APIs differ: `fetch()` rejects with the reason itself. To find out why something was cancelled, read `signal.reason`.

Cancellation does not undo effects that have already happened. Nor can it interrupt a handler that ignores the signal or blocks the event loop.

`AbortSignal.timeout(50)` creates a signal that aborts after about 50 ms with a `TimeoutError` as its reason. `AbortSignal.any([callerSignal, timeoutSignal])` combines signals: whichever aborts first ends the operation and supplies the reason.

## 10.3 Build a small bounded worker pool

The [reference implementation](./solution.js) exports this function:

```js
const results = await mapTicketsBounded(ids, checkTicket, {
  concurrency: 2,
  signal: requestSignal,
});
```

It validates input before starting, creates at most `Math.min(concurrency, ids.length)` worker loops, and stores each handler's result at its **original input index**. A worker claims a new ID only after the previous handler settles. Duplicate IDs are still separate occurrences.

Each handler receives `{ index, signal }`. The signal combines optional caller cancellation with the pool's own stop signal. The pool stops launching new work after an abort or the first failure. It then **waits for handlers that already started to settle** before reporting the reason. Otherwise the caller would see a failure while other handlers were still making changes.

Each worker runs this loop:

```mermaid
flowchart TD
  A{"Aborted, or no IDs left?"}
  A -- "no" --> B["Claim the next index"]
  B --> C["Await the handler"]
  C -- "fulfilled" --> D["Store the result at that index"]
  D --> A
  C -- "rejected" --> E["Record the first failure and abort the shared signal"]
  E --> F["Worker ends"]
  A -- "yes" --> F
```

The pool waits for every worker to end. Then it returns the results, or rejects with the first failure or the caller's abort reason.

This choice has a cost. If a handler ignores the signal and never settles, the pool never settles either. Give each downstream call its own timeout.

## 10.4 Choose what happens on failure

`Promise.all()` rejects on the first input rejection, **without cancelling the other started operations**. `Promise.allSettled()` waits for all inputs and describes each outcome as fulfilled or rejected. `Promise.race()` settles when one input settles, but does not stop the rest. None of them limits concurrency.

Our pool makes a different choice: **stop on the first failure or cancellation, request cooperative cancellation of active handlers, drain those handlers, then reject**. An import that should continue past bad tickets needs a different contract, for example one outcome per ticket in the style of `allSettled()`.

## 10.5 Practice and reflection

Complete [the lab](./lab.md), then inspect the [explained solution](./solution.md). The checker holds handlers open and releases them one by one, so it can verify the limit without depending on timing. It also covers failure and cancellation.

```sh
npm test
node check.mjs ./solution.js
# After writing your own implementation:
node check.mjs ./lab-answer.js
```

**Recap:** `Promise.all()` over a list has no limit; a small worker pool does. An `AbortSignal` asks for cancellation, and the receiving code must cooperate. Stopping new work, waiting for active work and undoing finished work are three separate problems.

[Previous chapter](../09-microtasks-nexttick-and-starvation/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../11-paths-and-filesystem-safety/README.md)

## Further reading

- [AbortSignal](https://nodejs.org/api/globals.html#class-abortsignal): `reason`, `throwIfAborted()`, `timeout()` and `any()`
- [Cancelling timers](https://nodejs.org/api/timers.html#cancelling-timers)
- [MDN: Promise concurrency](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise#promise_concurrency): `all`, `allSettled`, `any` and `race` compared

[Verification record](../../docs/verification/10-cancellation-and-bounded-concurrency.md)
