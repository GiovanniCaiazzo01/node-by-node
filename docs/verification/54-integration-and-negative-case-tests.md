# Verification record: 54. Integration and negative-case tests

Dated evidence for [the lesson](../../chapters/54-integration-and-negative-case-tests/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation consulted **2026-11-13**: [Node.js test runner](https://nodejs.org/api/test.html) (`node:test` and `node --test`), [Fastify testing guide](https://fastify.dev/docs/latest/Guides/Testing/) (`app.inject()` without a listening socket), [node-postgres transactions](https://node-postgres.com/features/transactions) (one client per transaction), and [PostgreSQL 18 ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html). The ticket IDs, fixture rows, public fields and error names are **this course's design**, inherited from Chapters 51–52.

Additional primary sources checked **2026-11-13**: [Fastify Testing](https://fastify.dev/docs/latest/Guides/Testing/), [node-postgres parameterized queries](https://node-postgres.com/features/queries), [PostgreSQL 18 CREATE SCHEMA](https://www.postgresql.org/docs/18/sql-createschema.html), [DROP SCHEMA](https://www.postgresql.org/docs/18/sql-dropschema.html) and [UPDATE](https://www.postgresql.org/docs/18/sql-update.html). The fixture name, HTTP error mapping, test data, role vocabulary and status transitions are course decisions.

On Linux x86_64 with Node.js `v22.16.0`, all three newly authored JavaScript files passed `node --check`; the updated `package.json` parsed. `node check-http.mjs` and `node check-http.mjs app.mjs` without database variables both exited **2** as intended; a non-loopback `PGHOST` also exited **2**. The npm registry lookup returned `EAI_AGAIN`, and Docker/`psql` are absent. **No Fastify installation, live `app.inject()`, PostgreSQL query, concurrent SQL update, schema creation or schema cleanup has been executed.**

The [progress record](../README.md) and [local verification queue](../LOCAL-VERIFICATION.md) distinguish source checks from runtime evidence. **Status: PARTIAL.** The earlier offline integration tests remain useful but do not prove this new HTTP/database adapter works.

**Local verification, 2026-11-28:** The offline suite and both combined Fastify/PostgreSQL runs passed, including state checks after rejected requests. See [commands and environment](../LOCAL-VERIFICATION.md#verified-fastify-and-postgresql-workflows).
