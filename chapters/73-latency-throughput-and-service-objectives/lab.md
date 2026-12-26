# Lab — Do errors spend a latency budget?

Your team receives a report that most successful ticket requests finish quickly. The report ignores 503 responses. Build a request-based service-level indicator (SLI) that does not hide those failed attempts.

Starting with [starter.mjs](./starter.mjs), implement `summarizeWindow(samples, { thresholdMs, target, elapsedMs })`. Every sample has an HTTP `status` and `durationMs`. All requests in the provided measured window are eligible, including non-2xx responses. A **good** request is a 2xx response completed in no more than `thresholdMs`.

Return `attempts`, `good`, `bad`, `errors`, `goodRatio`, `errorRate`, `throughputPerSecond`, `p50Ms`, `p95Ms`, `p99Ms`, `allowedBad`, `budgetRemaining`, and `meetsObjective`. Compute nearest-rank percentiles on successful durations only. Return `null` if none succeeded. Reject an empty window, invalid statuses, invalid durations, nonpositive elapsed time/threshold, and targets outside `(0, 1]`.

For 10 requests with eight good, one slow success and one fast 503, a target of 80% allows two bad requests. The remaining budget should be zero, even though the successful p95 is 200 ms. For a two-request window with a 95% target, even one bad request exceeds the budget. Also test 25 requests with a 28% target: **seven** good responses are enough, but six are not. JavaScript's decimal multiplication can put a mathematically whole count just above an integer, so verify the actual good-request ratio at the boundary.

Run locally with Node.js 22 or later:

```sh
node check.mjs starter.mjs    # FAIL, expected: it counts the fast 503 as good
node check.mjs solution.mjs   # PASS
node --test slo.test.mjs
```

The checker imports and executes a candidate: use only a trusted local file. Write your own replacement before reading [solution.md](./solution.md).
