# Verification record: 49. Login, sessions and tokens

Dated evidence for [the lesson](../../chapters/49-login-sessions-and-tokens/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources consulted **2026-11-13**: [Node.js Crypto](https://nodejs.org/api/crypto.html) (`randomBytes` and `createHash`), [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP JSON Web Token](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html), [node-postgres parameterized queries](https://node-postgres.com/features/queries), and [PostgreSQL 18 DELETE](https://www.postgresql.org/docs/18/sql-delete.html). TTL, strict header grammar and token encoding are explicit teaching choices.

Initial authoring run: Linux x86_64, Node.js v22.16.0. The dependency-free demo and four original offline tests passed in the previous increment. This increment added two passing offline route-handler tests and six passing new JavaScript syntax checks on Node.js v22.16.0 (including the guarded checker). npm registry DNS returned EAI_AGAIN; the integration checker preflight returned exit 2 for missing/incorrect CLI arguments and separately for missing disposable PostgreSQL settings. No Fastify runtime, live PostgreSQL, JWT library or behavioral integration test was executed. The precise progress and follow-up are recorded in [project state](../README.md).

**Local verification, 2026-11-28:** The offline suite and both Fastify/PostgreSQL reference runs passed, including independent revocation and expiry. The starter returned 501 and the candidate that kept sessions after logout was rejected. See [commands and environment](../LOCAL-VERIFICATION.md#verified-fastify-and-postgresql-workflows).
