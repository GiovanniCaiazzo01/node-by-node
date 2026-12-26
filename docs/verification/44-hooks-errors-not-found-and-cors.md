# Verification record: 44. Hooks, errors, not-found and CORS

Dated evidence for [the lesson](../../chapters/44-hooks-errors-not-found-and-cors/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official material checked **2026-11-12**: [Fastify Hooks](https://fastify.dev/docs/latest/Reference/Hooks/), [Fastify Server / error and not-found handlers](https://fastify.dev/docs/latest/Reference/Server/), [Fastify Errors](https://fastify.dev/docs/latest/Reference/Errors/), and the [@fastify/cors plugin README, compatibility and options](https://github.com/fastify/fastify-cors). The course pins `fastify@5.12.8` and `@fastify/cors@11.3.1` as a teaching choice. The plugin's 11.x series targets Fastify 5.x, according to its project documentation.

The initial review on 2026-11-12 covered syntax and CLI usage while the Fastify and CORS dependencies were unavailable. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. With `@fastify/cors@11.3.1`, the example showed the expected hook order. The checker confirmed the scoped gate, sanitized error responses and allowed-origin preflight. It rejected the starter for a missing response header and the incorrect handler for exposing an internal diagnostic.
