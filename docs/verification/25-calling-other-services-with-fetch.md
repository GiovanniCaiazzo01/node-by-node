# Verification record: 25. Calling other services with fetch

Dated evidence for [the lesson](../../chapters/25-calling-other-services-with-fetch/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Checked **2026-11-10**: [Node.js globals / fetch and AbortSignal](https://nodejs.org/api/globals.html) (`fetch`, `AbortSignal.timeout`, `AbortSignal.any`; current online page displayed Node.js v26.13.0); [Node.js Fetch guide](https://nodejs.org/learn/getting-started/fetch); [MDN fetch](https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch) (HTTP error versus Promise rejection); [MDN Response.ok](https://developer.mozilla.org/en-US/docs/Web/API/Response/ok), [Response.body](https://developer.mozilla.org/en-US/docs/Web/API/Response/body), and [ReadableStreamDefaultReader.read](https://developer.mozilla.org/en-US/docs/Web/API/ReadableStreamDefaultReader/read). API behavior was locally exercised on Node.js v22.16.0; the online docs version was **not** the tested runtime. Budgets, error taxonomy, accepted response shape and redirect policy are design choices, not requirements imposed by Node.js.

For exact executed commands, test counts, and limitations see [project memory](../README.md). Not verified: independent published-tree checkout, macOS/Windows/other Node releases, real external DNS/TLS/proxies, persistent upstream saturation, untrusted destination SSRF defenses, production traffic or latency/throughput benchmarks. Loopback tests do not establish production resilience.

**November 28 follow-up:** All 14 checks passed on Node.js 24.22.1 in a clean copy, including with a controlled 650 ms delay before the first request. A deliberately failing candidate confirmed that the checker loads the file passed on the command line. [Reproduction record](../LOCAL-VERIFICATION.md#local-regression-sweep-on-nodejs-24).
