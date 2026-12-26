# Verification record: 73. Latency, throughput and service objectives

Dated evidence for [the lesson](../../chapters/73-latency-throughput-and-service-objectives/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources reviewed **2026-11-14**: [Google SRE Workbook, Implementing SLOs](https://sre.google/workbook/implementing-slos/) for good-event ratios, error budgets and windows; [Prometheus histogram quantiles](https://prometheus.io/docs/prometheus/latest/querying/functions/#histogram_quantile) for estimation from cumulative buckets; [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html) for `performance.now()`; [Node.js HTTP](https://nodejs.org/api/http.html) and [Node.js fetch/AbortSignal](https://nodejs.org/api/globals.html) for the local example. The response patterns, 30/50-ms thresholds, 80/95% targets, eligibility convention and nearest-rank estimator are **teaching decisions**.

The execution results and any limitations for this increment are recorded in [project status](../README.md). No PostgreSQL, Fastify, Redis, external monitoring, production load, collector, long-window telemetry or SLA compliance is claimed here.

**Correction verified 2026-11-17:** The [ECMAScript Number specification](https://tc39.es/ecma262/#sec-ecmascript-language-types-number-type) and [Math.ceil specification](https://tc39.es/ecma262/#sec-math.ceil) describe binary floating-point arithmetic and rounding. A reproduced `0.28 * 25` boundary exposed an extra required good request in the previous code. The [new regression checks](../../chapters/73-latency-throughput-and-service-objectives/budget-rounding.test.mjs) cover exact and below-target ratios, alongside the existing HTTP checks; actual commands and outcomes are in [project status](../README.md).
