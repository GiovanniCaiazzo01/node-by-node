# Verification record: 63. Multipart uploads and streaming safety

Dated evidence for [the lesson](../../chapters/63-multipart-uploads-and-streaming-safety/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation reviewed **2026-11-14**: [Fastify multipart README](https://github.com/fastify/fastify-multipart#readme) (parts iterator, limits, file stream consumption and `bodyLimit` distinction), [Fastify multipart releases](https://github.com/fastify/fastify-multipart/releases/tag/v10.1.8), [August 2026 multipart cleanup advisory](https://github.com/fastify/fastify-multipart/security/advisories/GHSA-62qx-hpj5-j6hc), [Node.js stream API](https://nodejs.org/api/stream.html) and [Node.js pipeline](https://nodejs.org/api/stream.html#streampipelinesource-transforms-destination-options). The budgets, PNG fixture, actor callback boundaries and stream-only receipt are **course choices**. The stream-draining example follows the [Fastify multipart streaming notes](https://github.com/fastify/fastify-multipart#usage), [Busboy file-stream events](https://github.com/fastify/busboy#busboy-special-events) and [Node stream completion API](https://nodejs.org/download/release/v22.16.0/docs/api/stream.html). The [project record](../README.md) reports the parser and cancellation checks.
