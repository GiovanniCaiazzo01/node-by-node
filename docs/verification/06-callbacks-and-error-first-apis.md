# Verification record: 6. Callbacks and error-first APIs

Dated evidence for [the lesson](../../chapters/06-callbacks-and-error-first-apis/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official Node.js documentation consulted **2026-11-09**:

1. [Node.js File system API](https://nodejs.org/api/fs.html#fsreadfilepath-options-callback) — callback-style `fs.readFile`, `(err, data)` contract, UTF-8 option, and whole-file buffering (current docs show Node.js v26.13.0). [1]
2. [Node.js Errors API](https://nodejs.org/api/errors.html#error-propagation-and-interception) — asynchronous callback error propagation, synchronous throws and the limits of outer `try/catch`; system error codes (current docs show Node.js v26.13.0). [2]
3. [Node.js Learn: asynchronous flow control](https://nodejs.org/learn/asynchronous-work/asynchronous-flow-control) — callbacks and the readability cost of nested asynchronous workflows. [3]

**Local execution (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. Generated the dependency-free lockfile with `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`, then ran `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, and `node check.mjs ./solution.js` successfully. The checker passed eight tests covering callback ordering, success, missing-file and invalid-JSON error-first results, as well as the solution's successful and failed CLI paths. A scratch `lab-answer.js` adapted from the solution passed all eight checks; a deliberately incorrect scratch answer failed and was removed. `node --check` passed for each JavaScript file. Nine local Markdown links in the chapter docs were checked and resolved. No external packages, network requests, macOS/Windows runs, other Node versions, large/untrusted file tests, schema validation, HTTP requests or benchmarks were performed. This evidence applies to the exact educational fixtures, not arbitrary filesystem inputs.
