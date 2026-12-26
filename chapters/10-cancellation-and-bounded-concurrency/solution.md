# Explained solution — A bounded, cancellable ticket mapper

The implementation is in [solution.js](./solution.js). Its goal is not maximum throughput. It gives the caller a simple, explicit bound on **simultaneously outstanding** handlers and a cooperative way to stop.

First, validate the arguments and check the caller's signal **before** invoking any handler:

```js
if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
  throw new RangeError('concurrency must be a positive safe integer');
}
signal?.throwIfAborted();
```

This also rejects non-numeric and fractional limits. The function returns `[]` for an empty input after validation.

Next, the pool owns an `AbortController`. A worker receives the combined signal; it becomes aborted if **either** the caller cancels or another worker fails:

```js
const stop = new AbortController();
const sharedSignal = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
```

An independent worker loop claims the next index with `nextIndex++` before awaiting the handler. Since this claim is synchronous on the same event-loop thread, two loops cannot claim the same index between `await` boundaries. Each loop stores its result in `results[index]` rather than completion order. Starting `Math.min(concurrency, ticketIds.length)` workers prevents the pool from creating a Promise for every ticket upfront.

A failing worker records its rejection reason and calls `stop.abort(error)` once. Other workers check the combined signal before claiming more IDs. **Already-started handlers remain active.** Their handlers are given a signal, but some may ignore it. We use `await Promise.all(workers)` after catching failures inside the worker loops, so it waits for those loops to settle. The final rejection uses the stored handler reason if a handler failed first. If caller cancellation happened first, `sharedSignal.throwIfAborted()` reports that reason.

A handler can reject with `undefined`. Calling `abort(undefined)` still marks the signal as aborted, and observers receive the default `AbortError`. The separate record lets the pool reject with the handler's actual value after draining. [AbortController abort reason](https://dom.spec.whatwg.org/#dom-abortcontroller-abort).

This choice keeps an important invariant: **when the returned Promise settles, no handler started by this pool remains outstanding**, assuming each handler eventually settles. It does not reverse writes already performed. Nor does it provide a hard timeout for a handler that ignores the signal indefinitely.

Run the reference and tests:

```sh
npm start
npm test
node check.mjs ./solution.js
```

For a negative experiment, use a *disposable* `lab-answer.js` that simply returns `Promise.all(ticketIds.map(handleTicket))`. The checker should reject it: it lacks a concurrency cap and does not drain already-started work on early failure. Do not change the checked-in solution for the experiment.

**Tradeoff:** with a low limit, the import may finish later but avoid overwhelming a shared dependency. Raising the limit can increase overlap, but only measurements under the real dependency's capacity can show whether that helps. A real HTTP/API layer also needs admission control for **how many imports may start at once**; a per-import concurrency limit does not impose a global service-wide limit.
