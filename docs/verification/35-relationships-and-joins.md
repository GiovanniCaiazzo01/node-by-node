# Verification record: 35. Relationships and joins

Dated evidence for [the lesson](../../chapters/35-relationships-and-joins/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 sources reviewed **2026-11-12**:

- [Table expressions: joined tables, inner and outer joins](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [Foreign keys and primary keys](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [SELECT and table aliases](https://www.postgresql.org/docs/18/sql-select.html)
- [Conditional expressions and COALESCE](https://www.postgresql.org/docs/18/functions-conditional.html)
- [PL/pgSQL exception handling](https://www.postgresql.org/docs/18/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING)
- [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html)
- [psql and ON_ERROR_STOP](https://www.postgresql.org/docs/18/app-psql.html)

**Initial offline verification.** Shell preflight and links were checked first. The later run below executed the joins and rollback checks against PostgreSQL.

**Local verification, 2026-11-28:** The chapter example and two reference runs passed on PostgreSQL 18.6. The starter and both incorrect join candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
