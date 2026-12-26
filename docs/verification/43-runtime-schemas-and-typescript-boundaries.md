# Verification record: 43. Runtime schemas and TypeScript boundaries

Dated evidence for [the lesson](../../chapters/43-runtime-schemas-and-typescript-boundaries/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation checked **2026-11-12**: [Fastify Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), [Routes](https://fastify.dev/docs/latest/Reference/Routes/), [Fastify v5 migration guide](https://fastify.dev/docs/v5.0.x/Guides/Migration-Guide-V5/), [TypeScript](https://fastify.dev/docs/latest/Reference/TypeScript/), [Type Providers](https://fastify.dev/docs/latest/Reference/Type-Providers/) and [TypeScript Handbook — Everyday Types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html). Dependency versions `fastify@5.12.8` and `typescript@5.8.3` are the teaching pins.

The initial review covered static Node.js and TypeScript checks while the Fastify dependency was unavailable. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. The example returned 200 with the public fields and 400 for a short title. The starter returned 501 on creation. The candidate without schemas exposed the internal note and owner ID. With TypeScript 5.8.3, `npm run typecheck` passed and `npm run typecheck:unsafe` exited 2 with TS2322.
