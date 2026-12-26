# Verification record: 20. Memory, garbage collection and lifecycle basics

Dated evidence for [the lesson](../../chapters/20-memory-garbage-collection-and-lifecycle-basics/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary sources reviewed **2026-11-10**: [1] [Node.js Understanding and Tuning Memory](https://nodejs.org/learn/diagnostics/memory/understanding-and-tuning-memory); [2] [Node.js Process API — memoryUsage](https://nodejs.org/api/process.html#processmemoryusage) (current API documentation displayed v26.13.0); [3] [Node.js Using Heap Snapshot](https://nodejs.org/learn/diagnostics/memory/using-heap-snapshot); [4] [Node.js Tracing garbage collection](https://nodejs.org/learn/diagnostics/memory/using-gc-traces); [5] [Node.js Events API](https://nodejs.org/api/events.html) for `on()`, `off()` and `listenerCount()`. The timeline API and its 100-entry/4096-byte validation ceilings are **teaching design choices**.

**Local verification (2026-11-10):** Linux x86_64, Node.js v22.16.0, npm 10.9.2. [Exact commands and outcomes recorded in project memory](../README.md). Checks cover both normal and negative inputs and do not depend on GC timing. No claim of benchmark quality, heap profile evidence or production leak resolution is made.

**Not tested:** independent checkout of the published commit, macOS/Windows, other Node releases, production request load, real memory leak diagnosis, heap-snapshot acquisition, GC trace interpretation under meaningful load or memory budgets against hostile event producers. No performance results are asserted.
