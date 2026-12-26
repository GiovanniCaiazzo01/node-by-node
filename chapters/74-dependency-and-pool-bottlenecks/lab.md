# Lab — Do not hide a saturated dependency

A ticket report says the lookup dependency is fast, yet callers experience delays and some requests are rejected. The report measures only execution time and discards overload rejections. Fix the summary without changing the load or the gate.

Edit a copy of [`starter.mjs`](./starter.mjs) named `answer.mjs`. Export `summarizePressure(attempts)` with the same interface as `report.mjs`. Each attempt has `outcome: 'ok' | 'failed' | 'overloaded'`. A completed attempt must also have finite, nonnegative `queueMs` and `serviceMs`; rejected work must not carry phase timings.

Return an object containing `offered`, `completed`, `successes`, `failures`, `overloads`, `p95QueueMs`, `p95ServiceMs` and `p95TotalMs`. Use nearest-rank p95, as in Chapter 67. For each completed attempt, total time is `queueMs + serviceMs`. Include failed-but-completed attempts in the latency sample. Count overload rejections among offered attempts but do not assign them invented durations. Return `null` for all three percentiles if everything was rejected. Reject empty input, unknown outcomes and invalid timings with `TypeError`.

For these attempts:

```js
[
  { outcome: 'ok', queueMs: 0, serviceMs: 10 },
  { outcome: 'ok', queueMs: 50, serviceMs: 10 },
  { outcome: 'failed', queueMs: 80, serviceMs: 20 },
  { outcome: 'overloaded' },
]
```

Expect **4 offered, 3 completed, 2 successes, 1 failure and 1 overload**, with queue p95 **80**, service p95 **20** and total p95 **100** milliseconds. Explain in your own words why the 503-equivalent overload still matters, and why adding p95 queue to p95 service is not generally the same as p95 total.

From this chapter directory, create the copy and run the checker. Run it again after editing `answer.mjs`.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node --test pressure.test.mjs
```

The candidate check should fail before your fix and pass afterward. The checker also uses attempts whose queue and service peaks occur at different times. An all-overloaded window should leave all three percentiles `null`. `node --test pressure.test.mjs` exercises the reference gate and reporter. Run the checker with local code you trust. When finished, read [solution.md](./solution.md) and compare with [solution.mjs](./solution.mjs) and [report.mjs](./report.mjs).
