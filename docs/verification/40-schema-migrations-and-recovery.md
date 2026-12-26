# Verification record: 40. Schema migrations and recovery

Dated evidence for [the lesson](../../chapters/40-schema-migrations-and-recovery/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 documentation checked **2026-11-12**:

- [Modifying tables](https://www.postgresql.org/docs/18/ddl-alter.html), [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) and [constraints](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html), [ROLLBACK TO SAVEPOINT](https://www.postgresql.org/docs/18/sql-rollback-to.html) and [ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html)
- [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html) and [locking](https://www.postgresql.org/docs/18/explicit-locking.html)

**Initial offline verification.** On Linux x86_64 with Node.js 22.16.0, the verifier passed shell syntax and returned 2 for missing files or extra arguments. That version returned 1 for a nonempty candidate when Docker was missing.

**Local verification, 2026-11-28:** The SQL example and two reference runs passed on PostgreSQL 18.6. The starter, missing backfill and missing ledger candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
