# Verification record: 39. Connection pools and overload

Dated evidence for [the lesson](../../chapters/39-connection-pools-and-overload/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Authoritative sources reviewed **2026-11-12**:

- [node-postgres Pool API](https://node-postgres.com/apis/pool) — `max`, `connectionTimeoutMillis`, `waitingCount`, `release()`, idle errors and `end()`
- [node-postgres pooling guide](https://node-postgres.com/features/pooling) and [pool sizing guide](https://node-postgres.com/guides/pool-sizing)
- [node-postgres Client API](https://node-postgres.com/apis/client) — `statement_timeout`, parameters and client configuration
- [PostgreSQL 18 connection limits](https://www.postgresql.org/docs/18/runtime-config-connection.html) and [session timeout settings](https://www.postgresql.org/docs/18/runtime-config-client.html)

**Initial offline verification:** On Linux x86_64 with Node.js `v22.16.0`, `node --test admission.test.mjs` passed all four tests. `node --check` passed for the example, dispatcher candidates and checker. The initial checker returned exit 2 for extra arguments and exit 1 for a missing candidate or missing `pg`. Network and tool availability prevented running PostgreSQL during that pass.

**Local verification, 2026-11-28:** The live example completed six reads and rejected two as overload. The reference checker passed twice on PostgreSQL 18.6, including the statement timeout. Candidates that leaked a client after a successful read or a failed query exited 1. PostgreSQL reported zero open lesson sessions afterward. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
