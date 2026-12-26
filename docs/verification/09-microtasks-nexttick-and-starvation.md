# Verification record: 9. Microtasks, nextTick and starvation

Dated evidence for [the lesson](../../chapters/09-microtasks-nexttick-and-starvation/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references consulted online **2026-11-09**:

1. [Node.js `process.nextTick()` and `queueMicrotask()`](https://nodejs.org/api/process.html#when-to-use-queuemicrotask-vs-processnexttick) — next-tick queue, Legacy status, CommonJS/ESM top-level ordering (current page displayed Node.js v26.13.0). [1]
2. [Node.js: The Event Loop](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick) — next-tick starvation, event-loop phases and ordering warnings. [2]
3. [MDN: Using microtasks](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide) — queue draining, recursive microtasks and starvation. [3]
4. [Node.js timers](https://nodejs.org/api/timers.html#timerspromisessetimmediatevalue-options) — Promise-based `setImmediate()` and the check phase (current page displayed Node.js v26.13.0). [4]

**Local execution (2026-11-09):** Linux x86_64, Node.js `v22.16.0` and npm `10.9.2`. The exact locally drafted chapter files passed `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start` and `npm test` (**10/10 tests**); `node check.mjs ./solution.js` also passed. The checker covers CommonJS/ESM ordering, finite starvation, successful and failing lab cases, and an immediate callback running between batches. A scratch lab-answer copy and an intentionally incorrect answer were checked separately (details in `docs/README.md`). This does **not** by itself establish an independent execution of the published GitHub tree. No macOS/Windows, other Node/npm lines, registry-backed installation, HTTP server, database, large production workloads or benchmarks were tested.
