# Solution — Overlap independent waits, then measure again

The [reference implementation](./solution.mjs) starts the ticket and activity reads in the same synchronous turn, before awaiting their results:

```js
export async function loadTicketView(ticketId, { loadTicket, loadActivity }) {
  const [ticket, activity] = await Promise.all([
    loadTicket(ticketId),
    loadActivity(ticketId),
  ]);
  return { id: ticket.id, title: ticket.title, commentCount: activity.commentCount };
}
```

The key change is **when the second function is called**. In the [sequential version](./baseline.mjs), `loadActivity` is called only after `loadTicket` settles. In the solution, both calls begin before `Promise.all` waits. A held-promise contract check is more reliable than asserting that one benchmark run must be exactly twice as fast.

`Promise.all` preserves the order of the input expressions in its result array even if the activity read finishes first. Rejection of either loader rejects the combined operation. It does not cancel a sibling request that is still running. The demonstration treats dependency failures as HTTP 502 and uses per-call timeouts, but real services also require request-wide cancellation and a policy for consuming database connections.

Run:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs   # expected FAIL
node --test debug.test.mjs
node example.mjs
```

A correct result is necessary before comparing latency. Look across all three before/after pairs: keep the request count, failure counts, successful-request p95, offered load, completion throughput and downstream peak concurrency together. A lower p95 on the same synthetic workload supports a *local* benefit from overlapping these waits; it is not evidence that your real SQL queries can run faster or that an already saturated pool should receive more parallel work. If these reads had a dependency or required transaction-scoped ordering, the sequential form might be the correct one.
