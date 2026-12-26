# Verification record: 59. Pub/Sub and delivery guarantees

Dated evidence for [the lesson](../../chapters/59-pubsub-and-delivery-guarantees/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation checked **2026-11-13**: [Redis Pub/Sub semantics](https://redis.io/docs/latest/develop/pubsub/), [Redis `PUBLISH`](https://redis.io/docs/latest/commands/publish/), [node-redis Pub/Sub guide](https://redis.io/docs/latest/develop/use-cases/pub-sub/nodejs/), [Redis Streams](https://redis.io/docs/latest/develop/data-types/stream/), and [Node.js test runner](https://nodejs.org/api/test.html). The in-memory delivery step, 100-event safety cap, owner channel naming, event fields and lab are course design choices, not behavior verified on a live Redis server.

Authoring environment: Linux x86_64 with Node.js `v22.16.0`, npm `10.9.2`. `node example.mjs` produced the seven lines shown; `node --test memory-pubsub.test.mjs` passed 5/5, and the candidate checker passed for the reference solution and failed for the intended owner-leak starter. All authored JavaScript files passed `node --check`. No Redis/Node client installation, actual network publish, reconnect, subscriber crash, PostgreSQL transaction, Fastify HTTP test or performance measurement was performed. This is a **PARTIAL offline teaching increment**. See [progress](../README.md).

**Local verification, 2026-11-28:** Two Redis connections reproduced delivery while connected, loss during disconnection, and delivery only for a fresh event after reconnecting. See [commands and environment](../LOCAL-VERIFICATION.md#verified-redis-client-and-transport-exercises).
