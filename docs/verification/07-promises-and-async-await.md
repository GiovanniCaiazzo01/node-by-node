# Verification record: 7. Promises and async/await

Dated evidence for [the lesson](../../chapters/07-promises-and-async-await/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary references reviewed **2026-11-09**:

1. [Node.js `fsPromises.readFile`](https://nodejs.org/api/fs.html#fspromisesreadfilepath-options) — asynchronous Promise result, encoding and whole-file buffering (online docs displayed v26.13.0). [1]
2. [MDN `Promise.all()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) — ordering, rejection and no automatic cancellation. [2]
3. [MDN `async function`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function) — async return values, `await` and concurrent starts. [3]
4. [MDN `Promise.allSettled()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled) — collect all outcomes. [4]
5. [Node.js errors](https://nodejs.org/api/errors.html#error-propagation-and-interception) — rejected promises and system errors. [5]

**Execution (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. With no external dependencies, generated the lockfile using `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`; `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and `node --check` for the JavaScript files passed in the local copy. **11 tests passed**, covering success, rejection, ordering, failure without cancellation, CLI output and argument errors. A scratch copy of the solution passed; an intentionally wrong scratch answer failed the checker and was removed. No macOS/Windows, other Node versions, network installations, untrusted inputs, performance benchmarks or service/database tests were run. Reading Node 26 documentation does not mean Node 26 was execution-tested.
