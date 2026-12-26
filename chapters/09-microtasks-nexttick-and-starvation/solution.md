# Explained solution — Yield between ticket batches

The reference implementation is in [solution.js](./solution.js). It has one responsibility: visit each ID **in order**, while letting other event-loop callbacks run between groups.

First it checks the arguments. An array is necessary because the caller supplies an ordered sequence. The handler must be callable. The batch size must be a positive safe integer; zero would never make progress, while a fractional value does not describe a number of tickets. Validation happens before any update.

The key loop is short:

```js
for (let offset = 0; offset < ticketIds.length; offset += batchSize) {
  await yieldToEventLoop();
  for (const ticketId of ticketIds.slice(offset, offset + batchSize)) {
    await handleTicket(ticketId);
  }
}
```

Here `yieldToEventLoop` is the Promise-based `setImmediate` imported from `node:timers/promises`. `await` pauses **this async function**, not the entire process. The first `await` means callers get a Promise before any ticket handler runs. An immediate callback scheduled during one group can run before the following group's continuation. [The lesson](./README.md) explains why a chain of microtasks would not offer the same opportunity.

`slice()` collects a small group; it also preserves duplicate IDs. The inner `await` keeps asynchronous handler calls in input order. If one throws or rejects, the function rejects and skips remaining tickets. **Already completed updates are not rolled back**. This is not a database transaction, a durable job queue, or a concurrent worker pool.

Try the reference implementation:

```sh
npm test
node check.mjs ./solution.js
```

The checker covers both success and negative cases, plus a heartbeat scheduled with `setImmediate` between groups. As a deliberate counterexample, replace `await yieldToEventLoop()` with `await Promise.resolve()` **in a disposable copy**. A Promise microtask does not yield to the check phase, and the heartbeat test should fail. Do not change the reference file in place.

**Tradeoff:** waiting between groups adds scheduling overhead, so this is not automatically faster. It improves opportunities for unrelated callbacks to run. Huge individual handlers can still monopolize JavaScript, and a fully synchronous API cannot be made responsive by sprinkling `await` around CPU work. Later chapters introduce actual CPU parallelism, cancellation and resource limits where appropriate.
