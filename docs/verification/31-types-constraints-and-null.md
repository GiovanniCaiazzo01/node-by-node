# Verification record: 31. Types, constraints and NULL

Dated evidence for [the lesson](../../chapters/31-types-constraints-and-null/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 references checked 2026-11-11 and 2026-11-12: [types](https://www.postgresql.org/docs/18/datatype.html), [constraints](https://www.postgresql.org/docs/18/ddl-constraints.html), [defaults](https://www.postgresql.org/docs/18/ddl-default.html), [comparisons and NULL](https://www.postgresql.org/docs/18/functions-comparison.html), [three-valued logic](https://www.postgresql.org/docs/18/functions-logical.html), [exception handling](https://www.postgresql.org/docs/18/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING), [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html) and [`to_regnamespace()`](https://www.postgresql.org/docs/18/functions-info.html).

**Initial offline verification.** Shell syntax passed. The checker returned 2 for invalid arguments or filenames and 1 when Docker was unavailable. The later pass below exercised PostgreSQL.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The unfinished starter exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
