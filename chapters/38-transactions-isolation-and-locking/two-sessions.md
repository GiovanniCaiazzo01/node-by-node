# Two sessions — A write conflict you can observe

This exercise uses two PostgreSQL connections, because one `psql` process cannot show how two transactions interact.

Run it only against the disposable training database. These commands commit a small chapter-specific schema, so cleanup matters even if you stop halfway through. If the setup reports that the schema already exists, run the cleanup at the end of this page first.

## Start the shared training table

From this chapter directory, run once:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < setup-sessions.sql
```

Open **two terminal windows** in this same directory. In each, export the same disposable `DESK_PG_PASSWORD` and, for a custom project, the same `DESK_PG_PROJECT_NAME`. Start an interactive database session in each window (do not supply `-T`; Compose must allocate an interactive terminal):

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec db psql -X -U desk_local -d support_desk
```

Call one window **A** and the other **B**. Enter each small SQL block when the steps say to. Leave both sessions open until the exercise ends.

## Experiment 1 — Both read zero, one increment is lost

In **A**:

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
```

In **B**, before A commits:

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
```

Both reads should show **0**. In **A**:

```sql
UPDATE desk_ch38_sessions.tickets
SET revision = 1 WHERE ticket_id = 101;
COMMIT;
```

In **B**, *using its old decision to assign 1*:

```sql
UPDATE desk_ch38_sessions.tickets
SET revision = 1 WHERE ticket_id = 101;
COMMIT;
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
```

The final revision should be **1**, not 2. B did not overwrite a still-uncommitted change: A had already committed. B's application-chosen literal was stale. Wrapping the read and the write in a transaction did not help.

Reset in **A** (no open transaction):

```sql
UPDATE desk_ch38_sessions.tickets SET revision = 0 WHERE ticket_id = 101;
```

## Experiment 2 — A row lock is real

In **A**:

```sql
BEGIN;
UPDATE desk_ch38_sessions.tickets
SET revision = revision + 1 WHERE ticket_id = 101
RETURNING revision;
```

Keep **A**'s transaction open after it returns **1**. In **B**:

```sql
BEGIN;
SELECT revision FROM desk_ch38_sessions.tickets
WHERE ticket_id = 101 FOR UPDATE NOWAIT;
```

B should get a lock-not-available error. In **B**, display its SQLSTATE before rolling back the aborted transaction:

```sql
\echo :SQLSTATE
ROLLBACK;
```

The first line prints `55P03`. `psql` keeps the [status of the last SQL command](https://www.postgresql.org/docs/18/app-psql.html#APP-PSQL-VARIABLES) in this variable, so read it before `ROLLBACK`.

Then in **A**:

```sql
COMMIT;
```

Now in **B**, after A commits:

```sql
BEGIN;
SELECT revision FROM desk_ch38_sessions.tickets
WHERE ticket_id = 101 FOR UPDATE;
UPDATE desk_ch38_sessions.tickets
SET revision = revision + 1 WHERE ticket_id = 101
RETURNING revision;
COMMIT;
```

B should read **1**, then return **2** for its increment. The explicit `FOR UPDATE` is there to show the lock. A single relative `UPDATE` takes the row lock on its own.

## Experiment 3 — Two snapshots

In **A**:

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
```

In **B**, with no transaction left open:

```sql
UPDATE desk_ch38_sessions.tickets
SET revision = revision + 1 WHERE ticket_id = 101;
```

Back in **A**:

```sql
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
ROLLBACK;
```

A should read **2**, then **3**: READ COMMITTED takes a fresh snapshot for each statement.

Now in **A**:

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
```

In **B**:

```sql
UPDATE desk_ch38_sessions.tickets
SET revision = revision + 1 WHERE ticket_id = 101;
```

Back in **A**:

```sql
SELECT revision FROM desk_ch38_sessions.tickets WHERE ticket_id = 101;
ROLLBACK;
```

A should read **3** both times, even though B committed **4**. If A had tried to update the row instead of reading it, PostgreSQL would have rejected the update with SQLSTATE `40001`, because the row changed after A's snapshot. Repeat the experiment with an `UPDATE` in the last step to see it.

## Cleanup

Exit both sessions with `\q`, even if you stopped partway through. If a query is waiting, use Ctrl-C to cancel it first. Then remove the committed exercise schema from the chapter directory:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < cleanup-sessions.sql &&
  docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -XAt -U desk_local -d support_desk -c "SELECT to_regnamespace('desk_ch38_sessions') IS NULL;"
```

Look for `t` in the final line. If cleanup reaches its three-second lock timeout, close any remaining exercise sessions and run the block again. It is safe to run it more than once.
