# Verification record: 36. Aggregates and subqueries

Dated evidence for [the lesson](../../chapters/36-aggregates-and-subqueries/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 documentation reviewed **2026-11-12**: [aggregate functions](https://www.postgresql.org/docs/18/functions-aggregate.html), [introductory aggregates](https://www.postgresql.org/docs/18/tutorial-agg.html), [GROUP BY / HAVING](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-GROUP), [aggregate syntax and FILTER](https://www.postgresql.org/docs/18/sql-expressions.html#SYNTAX-AGGREGATES), [subquery expressions / EXISTS](https://www.postgresql.org/docs/18/functions-subquery.html), and [SELECT](https://www.postgresql.org/docs/18/sql-select.html).

**Initial offline verification.** The first pass derived the expected aggregates from the fixture. The live run below exercised the example and the reference and incorrect candidates.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The starter and both incorrect aggregate candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
