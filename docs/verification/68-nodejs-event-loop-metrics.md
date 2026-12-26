# Verification record: 68. Node.js event-loop metrics

Dated evidence for [the lesson](../../chapters/68-nodejs-event-loop-metrics/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources checked **2026-11-14**: [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html) (`monitorEventLoopDelay`, histogram units, `performance.eventLoopUtilization` and delta snapshots; current page displayed v26.13.1); [Node.js Process API](https://nodejs.org/api/process.html#processcpuusagepreviousvalue) (`process.cpuUsage` microseconds); [Don't Block the Event Loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) (synchronous JavaScript and pending work). The `10`-ms sampling resolution, approximately 100-ms block, 35-ms head/tail and sample reporting contract are **teaching choices**.

**Execution record:** see [current project status](../README.md) for actual test commands, environment and observed outcomes. No SQL/Fastify/Redis, profiling, production load, machine-wide CPU measurement or cross-version comparison is claimed here.
