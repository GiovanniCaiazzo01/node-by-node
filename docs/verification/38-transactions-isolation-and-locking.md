# Verification record: 38. Transactions, isolation and locking

Dated evidence for [the lesson](../../chapters/38-transactions-isolation-and-locking/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 references reviewed **2026-11-12**:

- [Transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html) and [transaction characteristics](https://www.postgresql.org/docs/18/sql-set-transaction.html)
- [Explicit locks and deadlocks](https://www.postgresql.org/docs/18/explicit-locking.html) and [`SELECT ... FOR UPDATE`](https://www.postgresql.org/docs/18/sql-select.html)
- [`BEGIN`](https://www.postgresql.org/docs/18/sql-begin.html), [`COMMIT`](https://www.postgresql.org/docs/18/sql-commit.html), [`ROLLBACK`](https://www.postgresql.org/docs/18/sql-rollback.html)
- [`SAVEPOINT`](https://www.postgresql.org/docs/18/sql-savepoint.html), [`ROLLBACK TO`](https://www.postgresql.org/docs/18/sql-rollback-to.html) and [`UPDATE`](https://www.postgresql.org/docs/18/sql-update.html)

**Initial offline verification.** Shell syntax, input preflight and local links were checked on Linux x86_64 with Node.js 22.16.0. The live run added concurrent sessions and rollback evidence.

**Local verification, 2026-11-28:** The example, both reference runs and the two-session walkthrough ran on PostgreSQL 18.6, including the lock conflict and snapshot observations. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).
