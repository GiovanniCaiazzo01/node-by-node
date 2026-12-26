# 73. Latency, throughput and service objectives

A ticket API may return most responses quickly while still failing many requests. A p95 value by itself can hide those errors. **How do you decide whether users are receiving an acceptable service?** Start by defining which requests count and what a good outcome means.

This chapter builds on the request measurements in [Chapter 67](../67-performance-experiments-and-baselines/README.md), the runtime signals in [Chapter 68](../68-nodejs-event-loop-metrics/README.md) and the metrics vocabulary in [Chapter 72](../72-metrics-and-distributed-tracing/README.md). It uses a tiny local HTTP server and needs only Node.js.

## 73.1 Latency and throughput answer different questions

**Latency** is how long one request takes. A percentile describes a position in a collection of durations. With the Chapter 67 nearest-rank convention, p95 is the duration at rank `ceil(0.95 × count)` after sorting successful requests. It does not measure the share of requests that failed. With fewer than 20 samples, nearest-rank p95 is simply the maximum, so small windows say little about the tail.

**Throughput** is the number of completed attempts divided by the measured wall-clock time. If 10 attempts finish during one second, observed throughput is 10 attempts per second. When several requests overlap, do not add their individual durations to calculate wall time.

Higher throughput does not prove lower latency or larger safe capacity. As concurrency rises, queues can grow and error rates may increase. Check the workload, offered traffic, completion rate, resource use and dependency limits before concluding why. Chapter 74 will investigate those bottlenecks.

## 73.2 Define a service-level indicator

A **service-level indicator (SLI)** measures an aspect of user-visible service behavior. Here we choose a request-based *good-event ratio*:

```text
good / eligible requests
```

In this chapter, every measured HTTP attempt is eligible. A request is good only if its status is in the 2xx range **and** its end-to-end duration is at most 50 ms. A fast 503 and a slow 200 both count as bad. A real API might exclude expected 4xx client errors; that decision must be documented, not guessed. Timeouts should also be represented as failed attempts when gathering real traffic, even when they have no HTTP status; this small input format only accepts completed HTTP responses.

A **service-level objective (SLO)** sets a target for the SLI over a stated window. For example, "at least 80% good ticket requests during these 10 measured attempts" suits a small exercise. Real SLOs usually have stricter targets over a window of days or weeks, such as 28 days.

An **error budget** is the portion of eligible events the target permits to be bad. For 10 attempts at an 80% objective, the budget is 2 bad events. If one request returned a 503 and another succeeded too slowly, the entire budget was spent. For just two requests with a 95% target, **zero** bad requests are allowed: you cannot spend 0.1 of a request.

The lab computes:

```text
allowedBad = total - ceil(target × total)
budgetRemaining = allowedBad - (total - good)
```

JavaScript stores most decimal fractions inexactly, so the direct calculation can be wrong at a boundary. For example, `0.28 * 25` evaluates to `7.000000000000001`. A direct `Math.ceil()` would incorrectly demand eight good requests rather than seven. The [implementation](./sli.mjs) checks neighboring whole-request counts using `good / total >= target` so a window with exactly seven good requests out of 25 meets a 28% target. Six out of 25 still fails.

A negative remainder means this window missed its objective. An SLO is an internal target. A **service-level agreement (SLA)** is a contract with consequences for missing it.

## 73.3 Keep percentiles, error rates and SLOs side by side

Consider 10 completed attempts: eight successful at 10 ms, one successful at 200 ms, and one 503 at 1 ms. The successful latency p95 is **200 ms**, the maximum of nine successes. The non-2xx error rate is **10%**. Under our 50-ms good-event threshold, **8/10 (80%)** requests are good. Those are three different statements about the same attempts.

A histogram groups durations into buckets. Unlike exact request samples, a bucketed histogram often estimates quantiles. Prometheus classic histogram buckets are **cumulative**, whereas Chapter 72's tiny in-memory model uses disjoint buckets. Do not interchange their representations. If most requests fail, a low p95 over successful responses alone is misleading; keep failure counts visible.

## 73.4 Observe actual loopback requests

```sh
cd chapters/73-latency-throughput-and-service-objectives
node --version   # Node.js 22 or later
node example.mjs
```

[demo-http.mjs](./demo-http.mjs) starts a real HTTP server on `127.0.0.1` with an ephemeral port. It sends two immediate 200 responses, one delayed 200 and one immediate 503, then closes the server. The client times each `fetch()` through consumption of its small response body. The [SLI function](./sli.mjs) reports how many attempts satisfied a **30-ms** illustrative objective and the measured completion rate. Since scheduling and startup costs vary, do not assume a fixed good count or a specific throughput number.

The output looks like:

```text
Statuses: 200, 200, 200, 503
Observed: 4 attempts, <observed good> good, <observed bad> bad
p95 of successful responses: <measured> ms
Completed attempts/s: <measured>
Illustrative objective met: <true or false>
Loopback exercise only; timings and compliance may vary.
```

The HTTP demo is sequential and client/server share a process. Its numbers vary between runs. The lab below uses a fixed set of requests so you can check the arithmetic exactly.

## 73.5 Independent lab: an error must not become a success

Read [lab.md](./lab.md). The [starter](./starter.mjs) labels a fast 503 as good by joining its success and speed conditions with `OR`. Replace that logic with the complete reporting contract, then inspect the [explained solution](./solution.md).

```sh
node --test slo.test.mjs
node check.mjs solution.mjs   # expected PASS
node check.mjs starter.mjs    # expected FAIL for a fast 503
```

The checker imports and runs the file you give it, so use only code you trust.

**Recap:** latency percentiles describe response time, throughput describes completions per unit wall time, and an SLI describes a declared subset of good outcomes. A measured objective is useful only if its denominator, window, error policy and data collection match user needs. Report errors alongside p95 and p99.

[Previous chapter](../72-metrics-and-distributed-tracing/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../74-dependency-and-pool-bottlenecks/README.md)

## Further reading

- [Google SRE Workbook: Implementing SLOs](https://sre.google/workbook/implementing-slos/): choosing SLIs, windows and error budgets.
- [Prometheus `histogram_quantile()`](https://prometheus.io/docs/prometheus/latest/querying/functions/#histogram_quantile): estimating percentiles from cumulative buckets.
- [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html): the clock used by the HTTP example.

[Verification record](../../docs/verification/73-latency-throughput-and-service-objectives.md)
