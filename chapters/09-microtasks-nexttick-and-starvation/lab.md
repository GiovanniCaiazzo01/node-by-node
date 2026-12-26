# Lab — Give other work a turn between ticket updates

A support-desk import receives a list of ticket IDs to update. Updating every ticket in one uninterrupted run could delay unrelated callbacks. Write a function that preserves input order but **yields between small groups of tickets**.

Create `lab-answer.js` in this chapter directory. Export exactly this function:

```js
export async function processTicketUpdates(ticketIds, handleTicket, batchSize = 2) {
  // Your implementation here.
}
```

You may import the Promise-based `setImmediate` from `node:timers/promises`. Use the API docs and [the lesson](./README.md), not [the solution](./solution.md), for your first attempt.

## Requirements

- `ticketIds` is an array of IDs. Call `handleTicket(id)` **once for each occurrence**, in input order. Duplicate IDs remain separate updates.
- `handleTicket` may be synchronous or asynchronous. **Await it** before moving to the next ticket. A thrown error or rejected Promise must reject `processTicketUpdates()` and prevent subsequent updates.
- Process at most `batchSize` IDs in a group, then give the event loop another opportunity to run before the next group. **Defer even the first group**: the function must not call `handleTicket` before returning its Promise to the caller. Use `await setImmediate()` before each group; `await Promise.resolve()` or recursive `queueMicrotask()` is not sufficient.
- Return the number of IDs processed on success. For an empty array, return `0` without calling the handler.
- Reject with `TypeError` when `ticketIds` is not an array or `handleTicket` is not a function. Reject with `RangeError` unless `batchSize` is a positive **safe integer**. Validate before processing any ticket.
- Keep this a small in-memory exercise: no file writes, network requests, package installs, retries or hidden global state.

Example input:

```js
const visited = [];
const count = await processTicketUpdates([42, 17, 42], (id) => {
  visited.push(id);
}, 2);
// count === 3; visited === [42, 17, 42]
```

A heartbeat illustrates the scheduling requirement. If your handler schedules `setImmediate(() => observed.push('heartbeat'))` when processing the **second** item of four (with batch size 2), that heartbeat should appear **before** the third item. Merely chaining microtasks does not give the heartbeat that opportunity.

## Check your work

```sh
cd chapters/09-microtasks-nexttick-and-starvation
node check.mjs ./lab-answer.js
```

The checker imports and runs your file; do not point it at untrusted code. It also checks the lesson's CJS/ESM examples and finite microtask chain. Start with the success case, then try wrong input, a throwing handler and the heartbeat case.

Once your checks pass, read [the explained solution](./solution.md). Ask yourself: **does waiting for one batch also guarantee that each individual handler is fast?** Why not?
