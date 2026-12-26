# Verification record: 28. Testing the native server

Dated evidence for [the lesson](../../chapters/28-testing-the-native-server/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official Node.js documentation reviewed **2026-11-10**: [Test runner](https://nodejs.org/api/test.html) (`node:test`, `node --test`, test failures and process exit), [HTTP](https://nodejs.org/api/http.html) (`server.listen`, `server.close`, `server.closeAllConnections`, `http.request`), [Performance measurement APIs](https://nodejs.org/api/perf_hooks.html) (`performance.now`) and [global `fetch` / `AbortSignal`](https://nodejs.org/api/globals.html). The live documentation pages displayed **Node.js v26.13.0**; the executed Node version and checks are recorded in [project memory](../README.md). The 2-second client timeout, 40-request sample, two concurrency levels, percentile rule and deliberately broken fixture are **teaching design choices**.

No external npm packages are needed. The checks use local loopback HTTP/1.1, not HTTPS, an actual browser, a reverse proxy, a database or an internet deployment. They do not verify all possible HTTP parsing failures, thread behavior, service capacity, real-world latency, cross-platform compatibility, or production readiness.
