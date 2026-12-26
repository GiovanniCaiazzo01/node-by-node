# Verification record: 45. Configuration, startup and graceful shutdown

Dated evidence for [the lesson](../../chapters/45-configuration-startup-and-graceful-shutdown/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation reviewed **2026-11-12**: [Node.js v22 process environment and signal events](https://nodejs.org/download/release/v22.16.0/docs/api/process.html), [Fastify Server — `listen()` and `close()`](https://fastify.dev/docs/latest/Reference/Server/), [Fastify Hooks — `onClose`](https://fastify.dev/docs/latest/Reference/Hooks/), and [Fastify Testing — `inject()`](https://fastify.dev/docs/latest/Guides/Testing/). The teaching package pins `fastify@5.12.8`.

On 2026-11-12 the six offline tests and syntax checks passed on Node.js v22.16.0. Registry access was unavailable for the initial Fastify checks. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. All six configuration and shutdown tests passed. The example changed readiness from 200 to 503. Both negative candidates incorrectly stayed ready. An invalid port stopped startup with exit 1. With a valid port, `npm start` served 200 responses on `/live`, `/ready` and `/desk/ping`. Separate SIGINT and SIGTERM runs each logged timer cleanup and exited 0.
