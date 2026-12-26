# Verification record: 30. Relational models and schemas

Dated evidence for [the lesson](../../chapters/30-relational-models-and-schemas/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 documentation reviewed 2026-11-11: [table basics](https://www.postgresql.org/docs/18/ddl-basics.html), [schemas](https://www.postgresql.org/docs/18/ddl-schemas.html), [constraints](https://www.postgresql.org/docs/18/ddl-constraints.html), [column catalog](https://www.postgresql.org/docs/18/catalog-pg-attribute.html), [`psql`](https://www.postgresql.org/docs/18/app-psql.html), [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html) and [`to_regnamespace()`](https://www.postgresql.org/docs/18/functions-info.html).

**Verification:** On Linux x86_64 / Node.js v22.16.0, the checker passed syntax checks and **21/21** isolated fake-Docker cases (Node orchestration, **not** SQL). On 2026-11-11 the owner separately reported successful **PostgreSQL 18.6** execution of the example, reference solution twice, three deliberately invalid fixtures and rollback cleanup. The writing environment did not independently repeat those database tests. Full dated histories remain in [project memory](../README.md).
