# Lab — Stop waiting for independent ticket data

The ticket view needs `loadTicket(ticketId)` and `loadActivity(ticketId)`. Each loader is asynchronous, uses only the ticket ID and returns a Promise. The current [`starter.mjs`](./starter.mjs) waits for the first before starting the second. The target is **overlapping waits**, not concurrent CPU execution.

Edit a copy of `starter.mjs` named `answer.mjs`. Keep the exported name and signature:

```js
export async function loadTicketView(ticketId, { loadTicket, loadActivity }) { /* ... */ }
```

Return `{ id: ticket.id, title: ticket.title, commentCount: activity.commentCount }`. Start **both** loader operations before either finishes, pass the original `ticketId` to each, and await both results. If either loader rejects, the returned Promise must reject; do not return an apparently successful partial view or swallow the error. The loaders in this lab return Promises and do not throw synchronously.

The checker holds both loader results unresolved until both loaders have been called. Its watchdog reports a timeout if a case stalls. It tests each loader failure separately and verifies that both loaders were called exactly once with the requested ID. You may use `Promise.all`, but do not add retries, caches, timeouts or extra calls to your answer.

From this directory, create the copy and run the checker. Run it again after editing `answer.mjs`.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs  # fails until fixed
node --test debug.test.mjs   # tests the stable reference behavior and live HTTP
node example.mjs             # independent before/after measurements
```

Success requires the correct combined view, two overlapping loader starts for the same ID, failure propagation and no extra loader calls. The `example.mjs` performance figures are **not** a pass/fail threshold: system scheduling makes them variable. Write a short explanation of why this change can improve I/O waiting without reducing query execution time, and when it would be unsafe (dependent queries, a full pool, transactional ordering).

Once you have tried it, read [solution.md](./solution.md) and compare [solution.mjs](./solution.mjs) with your code.
