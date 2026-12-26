# Verification record: 12. Reading and writing files

Dated evidence for [the lesson](../../chapters/12-reading-and-writing-files/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references checked online on **2026-11-09**:

1. [Node.js File system API](https://nodejs.org/api/fs.html) — synchronous/callback/Promise forms, `readFile`, `writeFile`, FileHandle close, `open` flags, `rename` and filesystem-concurrency warnings (current page displayed v26.13.0). [1]
2. [Node.js: Don't block the event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) — synchronous filesystem operations block event-loop progress. [2]

**Local execution (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. Generated the zero-dependency npm v3 lockfile using `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. Ran `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and syntax checks; **12/12 checker cases passed**. A scratch lab solution and deliberately incorrect implementation were checked separately (details in [project memory](../README.md)). The tested local files were checked against their Git blobs before publication. **Not verified:** Windows/macOS, other Node/npm versions, an independent checkout of the eventual published commit, live concurrent modifications, process crash/power loss, network filesystems, untrusted filesystem races, large/untrusted data, network npm installation or performance benchmarks.
