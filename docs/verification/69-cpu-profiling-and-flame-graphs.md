# Verification record: 69. CPU profiling and flame graphs

Dated evidence for [the lesson](../../chapters/69-cpu-profiling-and-flame-graphs/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources checked **2026-11-14**: [Node.js command-line CPU profiling flags](https://nodejs.org/api/cli.html) (the current page displayed v26.13.1; stable since Node 22.4.0); [Node.js Inspector CPU profiler](https://nodejs.org/api/inspector.html) (V8 profiling and `.cpuprofile` structure); [Visual Studio Code JavaScript profiling](https://code.visualstudio.com/docs/nodejs/profiling) (table, flame and left-heavy views); [Node.js event-loop blocking](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop). Counts, normalizing strategy, sample-ID summarizer, fixed workload and retention policy are **chapter design choices**.

The actual execution environment, tested commands, outputs and limitations are recorded in [project progress](../README.md). This lesson does not claim Fastify/PostgreSQL profiling, real production bottlenecks, validated latency gains or CPU-load estimates from sample percentages.
