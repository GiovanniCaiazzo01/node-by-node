# Verification record: 8. The event loop and timers

Dated evidence for [the lesson](../../chapters/08-the-event-loop-and-timers/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references reviewed online **2026-11-09**:

1. [Node.js: The Event Loop](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick) — poll/check/timers, I/O scheduling and Node.js 20/libuv 1.45 behavior. [1]
2. [Node.js: Timers](https://nodejs.org/api/timers.html) — `setImmediate()`, `setTimeout()`, minimum delay and lack of exact timing guarantees (online page displayed v26.13.0). [2]
3. [Node.js: Don't Block the Event Loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) — event-loop callbacks, native filesystem pool work and synchronous blocking. [3]

**Execution (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. A locally tested equivalent draft used the same example/solution logic and nine-case checker. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and `node --check` passed there (9/9 tests). A scratch answer passed; an intentionally incorrect answer failed. These commands have **not been rerun against this exact published tree**. File-link paths were checked against local and existing repository files. No macOS/Windows, other Node versions, network registry installation, real HTTP server, load test or benchmark was run.

On 2026-11-28, the exact chapter files from `e22a7ba` passed on Linux x86_64 with Node.js 26.13.1 and npm 11.20.0. From an empty cache, `npm ci --offline --ignore-scripts --no-audit --no-fund` succeeded. `npm start` printed the expected order and both `npm test` and `node check.mjs ./solution.js` passed 9/9.
