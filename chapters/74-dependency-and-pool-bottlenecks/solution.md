# Solution — Measure the wait you actually imposed

The complete reference implementation is [`report.mjs`](./report.mjs), exported as [`solution.mjs`](./solution.mjs). Its main correction is simple: **offered attempts include rejected work**, while latency measurements include only attempts that acquired a slot and completed or failed during dependency work.

First validate each input. An unknown outcome is not silently converted into success. An overloaded attempt has no queue/service phases, so keep it in the offered count without giving it a fictitious zero-duration dependency call. A completed failure still uses its measured queue and service timings; it is not discarded merely because it failed.

Next form three separate arrays for completed work: queue durations, service durations and **the sum of both stages for each attempt**. Sort each array and use `ceil(0.95 * length) - 1` as the zero-based nearest-rank index. If there were no completed attempts, return `null`, not zero. Finally count `ok`, `failed` and `overloaded` separately so a reader sees the cost of admission control.

Run:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs   # expected FAIL
node --test pressure.test.mjs
```

The starter fails first at the offered count, because it drops overloads. It also reports service time as total time.

The gate's bounded waiting helps avoid unlimited process memory and very long unobserved queues, but it introduces rejections. A production service additionally needs queue cancellation, per-operation deadlines, leak detection, downstream timeouts, and an explicit response policy. Adding more pool clients without measuring the database can make a slow system worse.
