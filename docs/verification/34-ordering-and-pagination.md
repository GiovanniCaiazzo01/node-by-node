# Verification record: 34. Ordering and pagination

Dated evidence for [the lesson](../../chapters/34-ordering-and-pagination/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 sources consulted **2026-11-12**: [sorting and NULL placement](https://www.postgresql.org/docs/18/queries-order.html), [LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html), [row constructors](https://www.postgresql.org/docs/18/sql-expressions.html#SQL-SYNTAX-ROW-CONSTRUCTORS), [row comparisons](https://www.postgresql.org/docs/18/functions-comparisons.html#ROW-WISE-COMPARISON), [SELECT](https://www.postgresql.org/docs/18/sql-select.html), [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html) and [psql](https://www.postgresql.org/docs/18/app-psql.html).

**Initial offline verification.** The expected rows were first derived from the fixed fixture. The live run below checked them against PostgreSQL.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The starter and both incorrect pagination candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
