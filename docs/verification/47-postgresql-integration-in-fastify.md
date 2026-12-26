# Verification record: 47. PostgreSQL integration in Fastify

Dated evidence for [the lesson](../../chapters/47-postgresql-integration-in-fastify/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources checked **2026-11-13**: [node-postgres queries](https://node-postgres.com/features/queries), [Pool API](https://node-postgres.com/apis/pool), [transactions](https://node-postgres.com/features/transactions), [Fastify lifecycle hooks](https://fastify.dev/docs/latest/Reference/Hooks/), [Fastify testing](https://fastify.dev/docs/latest/Guides/Testing/), [PostgreSQL 18 UPDATE and RETURNING](https://www.postgresql.org/docs/18/sql-update.html), and [PostgreSQL 18 transaction tutorial](https://www.postgresql.org/docs/18/tutorial-transactions.html). The fixed owner and ticket workflow are teaching choices, not defaults of Fastify or PostgreSQL. Teaching dependencies are pinned to `fastify@5.12.8` and `pg@8.23.1` in the chapter manifest.

**2026-11-13:** The repository contract was tested offline. The registry was unreachable (`EAI_AGAIN`) at that stage.

**2026-11-28:** The standalone block ran twice from a clean Linux x86_64 copy with no host `psql`. With PostgreSQL 18.6, the example showed the expected HTTP statuses `200`, `200` and `404`. A separate SQL query confirmed schema cleanup after each run and after a forced Node.js configuration failure. When the fixture already existed, setup failed and left its rows intact. The four offline tests and two reference checker runs passed, and both deliberately failing candidates were rejected for the expected reasons. See [the reproduction steps](../LOCAL-VERIFICATION.md#verified-chapter-47--fastify-and-postgresql-transactions) for versions and commands. Setup and cleanup use [Docker Compose exec](https://docs.docker.com/reference/cli/docker/compose/exec/) and [PostgreSQL 18 psql](https://www.postgresql.org/docs/18/app-psql.html), reviewed on November 28.
