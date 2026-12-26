# Verification record: 32. CRUD and RETURNING

Dated evidence for [the lesson](../../chapters/32-crud-and-returning/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 documentation reviewed **2026-11-12**:

- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html), [SELECT](https://www.postgresql.org/docs/18/sql-select.html)
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html), [DELETE](https://www.postgresql.org/docs/18/sql-delete.html)
- [RETURNING](https://www.postgresql.org/docs/18/dml-returning.html)
- [BEGIN](https://www.postgresql.org/docs/18/sql-begin.html), [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html), [psql](https://www.postgresql.org/docs/18/app-psql.html)

**Initial offline verification.** The wrapper passed shell syntax and returned 2 for a missing file or extra argument. In that version, a nonempty candidate returned 1 with Docker absent.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The starter and broad update candidate exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
