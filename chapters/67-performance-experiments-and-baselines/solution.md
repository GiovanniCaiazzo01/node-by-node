# Explained solution — keep the measured phase separate

The [reference solution](./solution.mjs) checks that `warmup` is an array and passes the measured phase to the same [summary function](./baseline.mjs) the example uses. Warm-up observations stay out of all measured metrics.

First, validate the measured array and elapsed wall time. A zero-duration run would make throughput meaningless. A nonfinite request duration should produce an error instead of corrupting a percentile. For each measured sample, increment the failure count or save its latency in the successful array.

Sort the successful latencies numerically. For `n` successes, the nearest-rank index for p95 is `Math.ceil(0.95 * n) - 1` because JavaScript arrays start at zero. The same rule applies to p50. With no successes, return `null`: a zero-millisecond latency would imply a success that never happened.

Divide the total **measured attempts** by the measured wall time in seconds for requests/s. That total includes failures because the generator did complete those attempts. Error rate also uses all attempts, while p50 and p95 describe only the successful responses. Other monitoring systems may use different percentile estimators or throughput definitions; state yours whenever you compare reports.

The [reference HTTP runner](./load.mjs) handles a different part of the experiment: it bounds concurrent requests, consumes response bodies, counts non-2xx and aborted requests as failures and returns elapsed wall time. Good summaries cannot rescue a biased workload. For a serious experiment you would also record service dependencies, repeat runs, keep error rates comparable and use a separate load generator if client contention is material.

The tests check the reporting logic and the loopback request path. For the performance of a real application, rely on repeated measurements of that application.
