# Verification record: 71. Structured logs and request correlation

Dated evidence for [the lesson](../../chapters/71-structured-logs-and-request-correlation/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official primary documentation checked **2026-11-14**: [Node.js AsyncLocalStorage](https://nodejs.org/api/async_context.html), [Fastify logging and redaction](https://fastify.dev/docs/latest/Reference/Logging/), [Fastify server request ID configuration](https://fastify.dev/docs/latest/Reference/Server/), [Fastify request.log](https://fastify.dev/docs/latest/Reference/Request/), and [Pino upstream project](https://github.com/pinojs/pino). `fastify@5.12.8` is the pinned chapter dependency (the same version as earlier Fastify chapters). Event names, allowed fields, locally generated IDs, dummy request delays and the two-ticket fixture are teaching choices, not distributed tracing or deployment defaults.

**Verified on November 19, 2026.** With Node.js 24.22.3, Fastify 5.12.8 and Pino 10.4.0, the three injected requests returned 200, 200 and 400. The logged IDs matched the responses, and the dummy authorization value and caller-supplied ID stayed out of the logs. All eight native tests passed. The starter failed the overlapping-request check. See the [verification record](../README.md).

**November 28, 2026.** The shared logger passed the [capstone request-log checks](../LOCAL-VERIFICATION.md#verified-capstone-request-logs) in a clean copy and in the container image. The implementation uses [Fastify LogController](https://fastify.dev/docs/latest/Reference/Server/#logcontroller).
