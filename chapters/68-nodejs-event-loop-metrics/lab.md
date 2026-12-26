# Lab — Read event-loop signals without mixing their units

You are adding a tiny metrics summary to the Support Desk API. A collector already supplies a histogram of **event-loop delay**, an **event-loop utilization (ELU)** snapshot, a **process CPU usage** delta and a wall-clock duration. Your job is to turn those readings into a safe, human-readable summary.

1. Copy `starter.mjs` to `my-answer.mjs` and export `summarizeMetrics({ delay, elu, cpu, wallMs })`.
2. Return exactly `delaySamples`, `p95DelayMs`, `maxDelayMs`, `eluPercent` and `processCpuPercent`.
3. Convert histogram nanoseconds to milliseconds. Call `delay.percentile(95)` only when `delay.count > 0`. Represent missing delay samples with `null`, not zero.
4. Convert the ELU fraction to a percentage. For CPU usage, add `cpu.user + cpu.system` (microseconds) and divide by the observed `wallMs * 1_000` (microseconds), then multiply by 100. **Do not use ELU as CPU usage.** A multithreaded process can exceed 100% for this CPU/wall ratio.
5. Reject a wall duration that is zero, negative or not finite. Reject a negative/non-integer sample count.

The checker supplies a controlled example with four samples, 24 ms p95 delay, 63 ms maximum delay, 40% ELU and 25% process CPU per wall time. It also supplies an empty histogram whose percentile method must not be called.

```sh
cd chapters/68-nodejs-event-loop-metrics
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs, then:
node check.mjs my-answer.mjs
node --test metrics.test.mjs
```

`check.mjs` tests your answer. The test suite exercises the reference solution and a real event-loop measurement. The checker imports and executes your candidate; use only code you trust. Compare with [solution.md](./solution.md) after your attempt.
