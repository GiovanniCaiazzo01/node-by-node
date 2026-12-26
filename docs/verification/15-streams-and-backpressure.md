# Verification record: 15. Streams and backpressure

Dated evidence for [the lesson](../../chapters/15-streams-and-backpressure/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation reviewed online **2026-11-10**:

1. [Node.js Stream API](https://nodejs.org/api/stream.html) — Readable/Writable streams, high-water mark, `write()`/`drain`, async iteration and Promise `pipeline()` with `signal` (current page displayed Node.js v26.13.0). [1]
2. [Node.js File system API](https://nodejs.org/api/fs.html) — file read/write streams and `highWaterMark`. [2]
3. [Node.js util.TextDecoder](https://nodejs.org/api/util.html#class-utiltextdecoder) — UTF-8 decoding with `{ fatal: true }`. [3]
4. [Node.js Backpressuring in Streams](https://nodejs.org/learn/modules/backpressuring-in-streams) — rationale for producer/consumer flow control. [4]

**Local verification (2026-11-10):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. Dependency-free lockfile generated with `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and syntax checks completed successfully; **14/14 tests passed**. These tests cover line boundaries, fragmented UTF-8, byte limits, parse/validation errors, source/sink errors, cancellation and a deliberately held slow destination. The initial test draft incorrectly assumed a non-object-mode stream would preserve string chunks; the corrected test uses an object-mode source to exercise the module's Buffer guard. No throughput or memory benchmark was run. Not tested: macOS, Windows, other Node/npm releases, a network destination, large untrusted inputs, hard cancellation of arbitrary upstream work, disk durability or independent checkout of this published commit.
