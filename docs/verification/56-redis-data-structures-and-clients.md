# Verification record: 56. Redis data structures and clients

Dated evidence for [the lesson](../../chapters/56-redis-data-structures-and-clients/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources checked **2026-11-13**: [Redis data types](https://redis.io/docs/latest/develop/data-types/), [node-redis connection lifecycle](https://redis.io/docs/latest/develop/clients/nodejs/connect/), [node-redis npm package](https://www.npmjs.com/package/redis), [TTL command semantics](https://redis.io/docs/latest/commands/TTL/), [EXPIRE](https://redis.io/docs/latest/commands/EXPIRE/), [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/), [official Docker image](https://hub.docker.com/_/redis). The chapter's key namespace, 90/60-second lifetimes and short reconnect policy are design choices, not Redis requirements.

Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`: `node --check` passed for all seven authored `.mjs` files; `node --test keyspace.test.mjs` passed **3/3** tests of the local-URL guard and isolated key naming. `npm view redis@6.3.1 version --fetch-retries=0 --fetch-timeout=2500` failed with `EAI_AGAIN`. `docker`, `redis-cli` and `redis-server` are unavailable. **No actual Redis command, `npm install`, Compose startup, persistence test or live negative `WRONGTYPE` check ran.** See [project progress](../README.md) and [pending local checks](../LOCAL-VERIFICATION.md).

**Local verification, 2026-11-28:** The example and Redis checker ran on Redis 8.2.11 with node-redis 6.3.1. The reference lab passed twice and the starter failed the expiration assertion. See [commands and environment](../LOCAL-VERIFICATION.md#verified-redis-client-and-transport-exercises).
