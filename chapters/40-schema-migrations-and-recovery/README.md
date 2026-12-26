# 40. Schema migrations and recovery

Our support desk already has tickets. The next version adds numeric priorities. How do we keep old urgency values and recover from a failed change?

A **schema migration** is a recorded change to the database structure, often including existing data.

## 40.1 Preserve the old information

Version 1 stores `urgency` as `high`, `normal` or `low`. Version 2 adds `priority integer`: **high = 1, normal = 2, low = 3**. The mapping is our own choice.

| Ticket | Old urgency | New priority |
| --- | --- | --- |
| 101 | high | 1 |
| 102 | normal | 2 |
| 103 | low | 3 |

Adding the column with `DEFAULT 2` straight away would give every existing ticket priority 2, including the urgent ones.

## 40.2 Expand, backfill, enforce

Add the column first, without removing `urgency`:

```sql
ALTER TABLE desk_ch40_demo.tickets ADD COLUMN priority integer;
UPDATE desk_ch40_demo.tickets
SET priority = CASE urgency
  WHEN 'high' THEN 1
  WHEN 'normal' THEN 2
  WHEN 'low' THEN 3
END;
ALTER TABLE desk_ch40_demo.tickets ALTER COLUMN priority SET DEFAULT 2;
```

The `UPDATE` **backfills** existing rows. A default supplies values for later inserts that omit the column; setting a default on an existing column does not backfill old rows.

Then require valid values:

```sql
ALTER TABLE desk_ch40_demo.tickets
  ADD CONSTRAINT priority_range CHECK (priority BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE desk_ch40_demo.tickets VALIDATE CONSTRAINT priority_range;
ALTER TABLE desk_ch40_demo.tickets ALTER COLUMN priority SET NOT NULL;
```

`CHECK` by itself accepts unknown results from `NULL`, so we also need `NOT NULL`. `NOT VALID` installs the check without initially scanning existing records; `VALIDATE CONSTRAINT` examines them later. New and updated rows are checked in either case.

That split pays off only when the steps run in **separate transactions**. `ADD COLUMN` takes an `ACCESS EXCLUSIVE` lock, which blocks reads and writes, and PostgreSQL holds it until the transaction ends. Our lab runs everything in one transaction, which is simple and fine for a small table. On a large, busy one, that would block the application for the whole backfill. There you would commit the new column first, backfill in batches, and validate last, each in its own transaction and with a short `lock_timeout`. `SET NOT NULL` also scans the table under that strong lock, unless a validated `CHECK (priority IS NOT NULL)` already proves there are no nulls.

## 40.3 Keep old application versions working

During a rolling deploy, old and new versions of the application run at the same time. An old instance still inserts `urgency = 'high'` and knows nothing about `priority`, so the new row gets the default of 2. Its real priority is lost, exactly the mistake the backfill avoided. A new instance that writes only `priority` fails, because `urgency` is still `NOT NULL`.

The usual answer is **expand and contract**:

```mermaid
flowchart LR
  A["Add nullable priority"] --> B["Deploy code that writes both columns"]
  B --> C["Backfill rows written by old code"]
  C --> D["Enforce CHECK and NOT NULL"]
  D --> E["Make urgency nullable, deploy code that uses only priority"]
  E --> F["Drop urgency"]
```

New code writes both columns before anything relies on the new one. Leave out the default until the backfill is done, so that rows inserted by old code stay `NULL` and are easy to find. The backfill runs once no old instance is left. Dropping `urgency` is a separate, later migration. The lab covers the three database steps in the middle: add, backfill and enforce.

## 40.4 Record versions with the changes

A small `schema_migrations` table stores the versions that have applied:

```sql
CREATE TABLE desk_ch40_demo.schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
```

The example starts at version 1. The new migration inserts version 2 inside the **same transaction** as the column and data changes. On failure before commit, ordinary transactional PostgreSQL schema changes and the history row roll back together. A real migration runner should also serialize concurrent attempts, detect edited migration files, inspect the current version and refuse duplicate applications. In practice, use an established tool such as [node-pg-migrate](https://github.com/salsita/node-pg-migrate) rather than writing your own.

## 40.5 Think about recovery first

A `SAVEPOINT` creates a point inside a transaction. `ROLLBACK TO SAVEPOINT` discards later work while keeping earlier work in the transaction. The example creates a trial column and discards it this way, then rolls back the full teaching schema.

A committed migration that dropped data cannot be reversed by a "down" script. You need a backup or point-in-time recovery, and you need to have tested restoring it. For most other mistakes, the practical fix is another migration that moves forward. In PostgreSQL, `CREATE INDEX CONCURRENTLY` cannot run inside a transaction block and a failed concurrent build leaves an invalid index that you must drop yourself.

Before a rollout ask whether older app instances can still run, how long locks may wait, whether the migration committed, and what data can be recovered.

## 40.6 Run the demonstration

Read [example.sql](./example.sql). It creates version 1, migrates the sample tickets, records version 2, discards a trial column and finally issues `ROLLBACK`. Expected ticket rows: `101|high|1`, `102|normal|2` and `103|low|3`; then versions 1 and 2, followed by `f` for the absent trial column.

From this chapter directory, against the disposable PostgreSQL 18 database in [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md):

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

## 40.7 Practice and compare failures

The [lab](./lab.md) provides [starter-v002.sql](./starter-v002.sql) and a seeded version-1 schema. Attempt the lab before reading [solution.md](./solution.md) or [solution-v002.sql](./solution-v002.sql). The [checker](./verify.sh) tests the historical mapping, constraints, version record, savepoint and final rollback.

```sh
sh verify.sh starter-v002.sql
sh verify.sh solution-v002.sql
sh verify.sh unsafe-no-backfill.sql
sh verify.sh unsafe-no-ledger.sql
```

The starter should exit 1. So should the migration [without a backfill](./unsafe-no-backfill.sql) and the one [without a version record](./unsafe-no-ledger.sql), even though both run without an SQL error of their own.

**Recap:** the SQL is usually the easy part of a migration. The hard questions are which application versions run beside it, how long it holds its locks, and what you will do if it commits and turns out to be wrong.

[Previous chapter](../39-connection-pools-and-overload/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../41-fastifys-request-reply-model/README.md)

## Further reading

- [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html): the lock level and scan behavior of each form, including `NOT VALID`.
- [Explicit locking](https://www.postgresql.org/docs/18/explicit-locking.html): which lock modes block which statements.
- [CREATE INDEX CONCURRENTLY](https://www.postgresql.org/docs/18/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY): the rules and how a build can fail.
- [Backup and restore](https://www.postgresql.org/docs/18/backup.html): dumps, base backups and point-in-time recovery.

[Verification record](../../docs/verification/40-schema-migrations-and-recovery.md)
