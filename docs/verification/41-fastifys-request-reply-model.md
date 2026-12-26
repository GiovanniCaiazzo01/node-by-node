# Verification record: 41. Fastify's request/reply model

Dated evidence for [the lesson](../../chapters/41-fastifys-request-reply-model/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official Fastify documentation checked **2026-11-12**: [Getting Started](https://fastify.dev/docs/latest/Guides/Getting-Started/), [Routes](https://fastify.dev/docs/latest/Reference/Routes/), [Request](https://fastify.dev/docs/latest/Reference/Request/), [Reply](https://fastify.dev/docs/latest/Reference/Reply/) and [Testing/inject](https://fastify.dev/docs/latest/Guides/Testing/). The version choice `fastify@5.12.8` is a pinned teaching dependency, based on the official [v5.12.8 security release](https://github.com/fastify/fastify/releases/tag/v5.12.8) published 2026-11-02. Node.js 22+ is a course choice; Fastify's [support policy](https://fastify.dev/docs/latest/Reference/LTS/) lists the supported Node.js lines.

On 2026-11-12 the syntax and CLI usage checks ran on Node.js v22.16.0. Registry access was unavailable for the initial Fastify checks. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. The injected example returned 200 for ticket 101, 404 for ticket 999 and 400 for an invalid ID. A real request to the listening server returned ticket 101 as JSON with status 200. The starter returned 501 on a valid request. The incorrect candidate returned 200 for an invalid ID.
