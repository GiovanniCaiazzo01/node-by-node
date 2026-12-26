# Verification record: 46. Layers without unnecessary abstraction

Dated evidence for [the lesson](../../chapters/46-layers-without-unnecessary-abstraction/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary references checked **2026-11-13**: [Fastify Routes and async handlers](https://fastify.dev/docs/latest/Reference/Routes/), [Fastify Plugins](https://fastify.dev/docs/latest/Reference/Plugins/), [Fastify Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), and [Node.js v22 test runner](https://nodejs.org/download/release/v22.16.0/docs/api/test.html). The three-layer decomposition and ticket transition policy are design choices, **not** API requirements. The package pins `fastify@5.12.8` as a teaching dependency.

On 2026-11-13 the six dependency-free service tests, domain example and syntax checks passed on Node.js v22.16.0. Registry access was unavailable for the initial Fastify checks. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. All six service tests passed. The domain example produced `conflict`, `updated`, `updated`. The HTTP example returned 200 for a permitted update and 409 for the backward transition. The starter returned 404 on a required route. The incorrect route accepted the forbidden transition with 200.
