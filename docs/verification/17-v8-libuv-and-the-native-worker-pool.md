# Verification record: 17. V8, libuv and the native worker pool

Dated evidence for [the lesson](../../chapters/17-v8-libuv-and-the-native-worker-pool/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation reviewed online **2026-11-10**:

1. [Node.js: Don't block the event loop or worker pool](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) — event loop, libuv worker pool and native API families.
2. [Node.js DNS API](https://nodejs.org/api/dns.html) — distinction between `dns.lookup` and `dns.resolve`.
3. [Node.js Zlib API](https://nodejs.org/api/zlib.html) — `gzip`, `gzipSync` and pool/memory considerations (current API pages displayed the Node.js v26 line).
4. [libuv threadpool documentation](https://docs.libuv.org/en/v1.x/threadpool.html) — default size, shared pool and startup setting.
5. [Node.js Worker threads](https://nodejs.org/api/worker_threads.html) — JavaScript Workers versus built-in asynchronous I/O.

**Local verification (2026-11-10):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund` produced the dependency-free lockfile. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and `node --check` on the four JavaScript files succeeded; **14/14 checks passed**. The deliberately unfinished starter failed as intended. The checker uses controlled Promise gates rather than nondeterministic elapsed-time assertions. This chapter does not test actual service throughput, native pool occupancy, OS-level I/O scheduling, macOS/Windows, other Node releases, or an independent published-tree checkout. No npm registry download was needed. See [project memory](../README.md).

**Focused validation review (2026-11-19):** A missing slot in a short notes array bypassed the earlier `notes.some(...)` input check, so the compressor could receive `undefined` despite the lab's validate-before-work rule. On Linux x86_64, Node.js `v22.16.0`, the hash-matched original code passed **14/14 existing** tests; the added pre-work validation regression failed (**14/15**, missing expected `TypeError`). After changing the check to `Array.from(notes).some(...)`, normal and strict-unhandled-rejection checker runs each passed **15/15**; `node --check` passed for the two JavaScript files and `node example.js` produced the expected three lines. This is a local JavaScript validation fix, **not** proof of libuv pool occupancy or throughput. Sources: [MDN Array.prototype.some](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/some) (empty slots are skipped) and [Node.js 22 zlib](https://nodejs.org/download/release/v22.16.0/docs/api/zlib.html) (asynchronous compression and threadpool use).
