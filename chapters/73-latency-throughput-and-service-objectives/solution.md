# Explained solution — Count user-visible outcomes

See [solution.mjs](./solution.mjs), which re-exports [sli.mjs](./sli.mjs).

First, validate the window. A NaN duration or an empty list must not become a reassuring success percentage. Count **all eligible attempts** in the denominator. Mark only a completed 2xx response at or below the latency threshold as good. A 503 in 1 ms is still bad; a 200 in 200 ms can also be bad under a 50-ms threshold.

Next, calculate the smallest **whole number of good requests** that meets the target. Mathematically, that is `ceil(target * total)`. At a 95% target and two requests, the minimum is two, so zero failures are allowed. But binary floating-point arithmetic can turn `0.28 * 25` into `7.000000000000001`. Simply taking `Math.ceil()` then incorrectly requires eight successes. The reference checks the neighboring integer counts using the actual `good / total >= target` comparison before calculating `allowedBad = total - requiredGood`. Thus 7/25 meets a 28% objective, and 6/25 does not. `budgetRemaining = allowedBad - bad` may be negative when the objective is missed.

Keep the p50, p95 and p99 of **successful** attempts separate from the good-event ratio. The percentiles describe the latency distribution of successful requests; the SLI includes both errors and slow successes. Throughput divides *completed attempts* by the whole measured window's elapsed seconds, not the sum of overlapping request times.

Real systems also need an explicit eligibility policy, time window, data-source coverage, error definitions and alerting approach. For example, many teams exclude expected client 4xx errors from availability SLIs. We count them here only because the lab declares every sample eligible. Choose your own definition and targets from what users need.
