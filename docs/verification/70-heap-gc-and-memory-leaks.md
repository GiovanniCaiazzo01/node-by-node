# Verification record: 70. Heap, GC and memory leaks

Dated evidence for [the lesson](../../chapters/70-heap-gc-and-memory-leaks/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official primary documentation consulted **2026-11-14**: [Node.js process.memoryUsage](https://nodejs.org/api/process.html#processmemoryusage), [Node.js v8.writeHeapSnapshot](https://nodejs.org/api/v8.html#v8writeheapsnapshotfilenameoptions), [Using Heap Snapshot](https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot), and [Tracing garbage collection](https://nodejs.org/en/learn/diagnostics/memory/using-gc-traces). The map-based request tracker, 90-operation workload, 12 synthetic retained objects, byte and active-entry ceilings and lab contract are **teaching choices**.

Actual environment, commands and outcomes for this increment belong in [project progress](../README.md). The example does **not** establish real Support Desk memory growth, process-wide leak rate, Worker heap usage, production heap-snapshot safety or a reliable reduction in RSS. No GC timing or memory-drop assertion is used to grade the lab.
