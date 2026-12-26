# Verification record: 42. Plugins, encapsulation and dependencies

Dated evidence for [the lesson](../../chapters/42-plugins-encapsulation-and-dependencies/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official Fastify documentation reviewed **2026-11-12**: [Plugins](https://fastify.dev/docs/latest/Reference/Plugins/), [Encapsulation](https://fastify.dev/docs/latest/Reference/Encapsulation/), [Decorators](https://fastify.dev/docs/latest/Reference/Decorators/), [Getting Started](https://fastify.dev/docs/latest/Guides/Getting-Started/), and [Testing](https://fastify.dev/docs/latest/Guides/Testing/). The course pins `fastify@5.12.8` and assumes Node.js 22+ in [package.json](../../chapters/42-plugins-encapsulation-and-dependencies/package.json); these are the versions used in this lesson.

Registry access was unavailable during the initial source and syntax review on 2026-11-12. The [project record](../README.md) preserves the original results.

**Verified on 2026-11-19** with Node.js v24.22.3, npm 11.9.0 and Fastify 5.12.8 on Linux x86_64. The reference checker passed twice. The example and checker confirmed that sibling plugins could share the desk repository while the customer label stayed in its own plugin. A second app used an independent repository. The starter lacked the requested route. The incorrectly scoped candidate exposed the repository at the root.
