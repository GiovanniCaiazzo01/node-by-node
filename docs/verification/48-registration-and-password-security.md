# Verification record: 48. Registration and password security

Dated evidence for [the lesson](../../chapters/48-registration-and-password-security/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation checked **2026-11-13**: [Node.js Crypto](https://nodejs.org/api/crypto.html) (`scrypt`, `randomBytes`, `timingSafeEqual`); [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) (Argon2id preference and scrypt work factors); [PostgreSQL 18 INSERT / ON CONFLICT / RETURNING](https://www.postgresql.org/docs/18/sql-insert.html); [Fastify validation and serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/); [Fastify testing](https://fastify.dev/docs/latest/Guides/Testing/). SQL shape, fixed email normalization and 201/409 responses are course design choices.

**Authoring checks (2026-11-13):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`; checked JavaScript syntax, ran the dependency-free example and four offline password tests successfully. Exact commands and limitations are recorded in [project progress](../README.md). **No Fastify runtime tests or real PostgreSQL concurrency results were executed** in the writer environment. At that stage, the two pinned dependencies had not been installed. Complete the [local verification queue](../LOCAL-VERIFICATION.md) before calling this chapter finished.

**Local verification, 2026-11-28:** The offline suite passed. Both Fastify/PostgreSQL reference runs passed the salted-password and concurrent-uniqueness checks. The starter returned 501 and the plaintext candidate was rejected. See [commands and environment](../LOCAL-VERIFICATION.md#verified-fastify-and-postgresql-workflows).
