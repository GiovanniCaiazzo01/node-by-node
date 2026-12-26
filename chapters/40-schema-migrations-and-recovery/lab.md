# Lab — Migrate ticket priorities without losing data

Your support desk already stores `urgency` as `high`, `normal` or `low`. Version 2 adds numeric `priority`. The business mapping is **high → 1, normal → 2, low → 3**.

The verifier begins a transaction, creates `desk_ch40_lab` and runs [seed.sql](./seed.sql). It inserts three tickets and records schema version **1**.

## What to build

Copy [starter-v002.sql](./starter-v002.sql) to `my-migration.sql` and complete it in this order:

1. Add `priority integer` to the existing tickets table. Preserve `urgency`, ticket IDs, owners and titles.
2. Backfill all three old ticket priorities from their original urgency, rather than assigning the same default to all.
3. Set a default of 2 for future inserts that omit priority.
4. Enforce values 1–3 with a named, validated `CHECK` constraint. Choose your own constraint name. Reject `NULL` with `NOT NULL`.
5. Insert version **2** into `desk_ch40_lab.schema_migrations` as the **last statement**.

Do not include `BEGIN`, `COMMIT`, `ROLLBACK`, `CREATE SCHEMA`, `DROP` or `psql` backslash commands. The verifier controls the transaction and the schema. Your migration should not produce result rows.

## Acceptance criteria

Historical rows must remain `101|high|1`, `102|normal|2`, `103|low|3`. A new ticket inserted without priority gets 2. It should accept each of 1, 2 and 3, and reject priorities outside that range and explicit `NULL`. Version history contains exactly 1 and 2, and a duplicate version-2 insert fails.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

From this directory, with the disposable Chapter 29 PostgreSQL 18 database running:

```sh
test -e my-migration.sql || cp starter-v002.sql my-migration.sql
sh verify.sh starter-v002.sql  # expected failure
# Edit my-migration.sql, then run:
sh verify.sh my-migration.sql
sh verify.sh solution-v002.sql
sh verify.sh unsafe-no-backfill.sql
sh verify.sh unsafe-no-ledger.sql
```

Try your work before viewing the [explained solution](./solution.md) or [reference SQL](./solution-v002.sql). The [incorrect historical mapping](./unsafe-no-backfill.sql) and [missing version record](./unsafe-no-ledger.sql) both run without an SQL error and still leave the database wrong.
