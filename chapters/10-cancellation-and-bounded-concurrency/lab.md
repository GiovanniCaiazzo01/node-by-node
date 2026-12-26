# Lab — Bound a ticket import and stop safely

An import has a list of ticket IDs. Write an asynchronous helper that checks several tickets at once, but never more than a caller-specified number. A cancelled or failed import must stop **starting** new checks.

Create `lab-answer.js` in this directory and export:

```js
export async function mapTicketsBounded(ticketIds, handleTicket, { concurrency = 2, signal } = {}) {
  // Your code here.
}
```

## Contract

- Require an array of IDs and a function handler. Reject with `TypeError` otherwise.
- Require `concurrency` to be a positive safe integer. Reject with `RangeError` otherwise. The default is `2`. If provided, `signal` must be an `AbortSignal` (reject with `TypeError` otherwise).
- Reject an already-aborted signal with **its original `reason`**, before running a handler. An empty input array resolves to `[]` without calling the handler.
- Call `handleTicket(id, { index, signal })` once for each occurrence of an ID, in input order of **starts**. At most `concurrency` handlers may remain in flight. Collect return values in original input order, even when completions occur out of order.
- Pass each handler an `AbortSignal` reflecting the caller's cancellation **and** an internal stop request if any handler throws or rejects. Use the existing global `AbortSignal.any()` if helpful. Do not require a handler to use the signal.
- On the first failure or an external abort, stop starting new handlers, **wait for already-started handlers to settle**, then reject with the original reason. Do not replace the first failure with a later cancellation error.
- Do not start unnecessary workers for an empty or short input list. Do not use network requests, third-party packages or unbounded queues.

Hint: create a small number of `async` worker loops. Each loop claims a shared next index, awaits a handler, and then checks whether it should claim another item. A controller owned by the pool can signal other workers when one fails.

## Try it

```sh
cd chapters/10-cancellation-and-bounded-concurrency
node check.mjs ./lab-answer.js
```

The checker imports the file, so only use a file you wrote or trust. Test the success path first, then try handlers that finish in reverse order, a handler that throws, and a caller that aborts while one handler ignores the signal. Compare your implementation with [the explained solution](./solution.md) after attempting the lab.

**Question:** if an in-flight handler does not observe cancellation, can your pool force it to finish? What can the pool still guarantee?
