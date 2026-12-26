# Verification record: 33. Filtering and searching

Dated evidence for [the lesson](../../chapters/33-filtering-and-searching/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 sources consulted **2026-11-12**:

- [`WHERE` and table expressions](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [Logical operators](https://www.postgresql.org/docs/18/functions-logical.html) and [SQL operator precedence](https://www.postgresql.org/docs/18/sql-syntax-lexical.html)
- [`LIKE`, `ILIKE` and `ESCAPE`](https://www.postgresql.org/docs/18/functions-matching.html)
- [Comparisons and `BETWEEN`](https://www.postgresql.org/docs/18/functions-comparison.html)
- [SELECT and ORDER BY](https://www.postgresql.org/docs/18/sql-select.html)
- [Date/time comparisons](https://www.postgresql.org/docs/18/functions-datetime.html)
- [`pg` parameterized queries](https://node-postgres.com/features/queries)

**Initial offline verification.** Shell syntax, input preflight and local links were checked on Debian 13 with Node.js 22.16.0. A later pass exercised the example and the SQL checker on PostgreSQL.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The starter and both incorrect query candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
