# Verification record: 10. Cancellation and bounded concurrency

Dated evidence for [the lesson](../../chapters/10-cancellation-and-bounded-concurrency/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources reviewed online **2026-11-09**:

1. [Node.js global AbortController / AbortSignal](https://nodejs.org/api/globals.html#class-abortsignal) — `abort`, `reason`, `throwIfAborted`, `timeout`, `any` and one-shot abort event. Current docs displayed Node.js v26.13.0; the code here was exercised on Node.js 22. [1]
2. [Node.js timers](https://nodejs.org/api/timers.html#cancelling-timers) — Promise-based timer cancellation and `AbortError`. [2]
3. [MDN Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) and [Promise.allSettled](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled) — fulfillment order, early rejection and collection of results. [3]

**Local verification (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. The chapter's zero-dependency lockfile was generated with `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. The draft passed `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start` and `npm test` (**11/11 tests**). See `docs/README.md` for additional evidence and any publication caveats. Tests exercise explicit limits, out-of-order completion, duplicate IDs, invalid inputs, failures, cooperative and uncooperative cancellation, timeouts and the demonstration. Not checked: a live database or HTTP service, production workloads, macOS/Windows, other Node/npm versions, real networking, hard-deadline enforcement or benchmarks.
