# 38. Transactions, isolation and locking

Two support agents read the same ticket revision, both decide to change it, and both save. If each writes the number it read plus one, one change can disappear. How do we group related writes and avoid overwriting somebody else's work?

A **transaction** is a group of database statements that succeeds or fails as one unit. **Isolation** controls what a transaction can see while others are running. A **row lock** lets PostgreSQL coordinate writes to the same record. These mechanisms solve different problems.

## 38.1 Commit or undo a group of changes

Imagine changing a ticket's status and adding an audit entry. If the first write succeeds but the second fails, the support desk would have a change with no record of who made it.

```sql
BEGIN;
UPDATE tickets SET status = 'resolved' WHERE ticket_id = 101;
INSERT INTO ticket_events (ticket_id, action) VALUES (101, 'resolved');
COMMIT;
```

`BEGIN` starts a transaction; `COMMIT` makes its changes visible to other sessions as a completed unit. `ROLLBACK` discards the transaction's changes instead. This fragment shows the pattern; the runnable example below creates its own table.

A **savepoint** marks a place *inside* an open transaction. `ROLLBACK TO SAVEPOINT` undoes later work without abandoning everything before it:

```sql
SAVEPOINT before_attempt;
UPDATE desk_ch38_demo.tickets SET revision = revision + 1
WHERE ticket_id = 101 RETURNING revision;
ROLLBACK TO SAVEPOINT before_attempt;
```

The outer transaction remains open, and nothing before or after the savepoint is permanent until the outer `COMMIT`.

## 38.2 A stale read can lose an update

Consider one row with `revision = 0`. Agent A and agent B each read zero. A then writes `revision = 1` and commits. B also writes the *literal value* `1`, based on an old read, and commits. The final value is **1**, although both agents intended to increment it.

```mermaid
sequenceDiagram
  participant A as Agent A
  participant DB as Ticket 101
  participant B as Agent B
  A->>DB: SELECT revision
  DB-->>A: 0
  B->>DB: SELECT revision
  DB-->>B: 0
  A->>DB: UPDATE revision = 1, COMMIT
  B->>DB: UPDATE revision = 1, COMMIT
  Note over DB: revision is 1, but two changes were made
```

PostgreSQL locks the row during each update, but the two updates run one after the other, so neither lock helps. B's mistake was made earlier, when the application decided what to write. This is a **lost update**.

If the only operation is an increment, ask PostgreSQL to compute it from the row it updates:

```sql
UPDATE desk_ch38_demo.tickets
SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1
RETURNING revision;
```

If another transaction is already updating the row, this statement waits for its lock. At the default **READ COMMITTED** isolation level it then continues with the newly committed row version, so both increments count. That works because the new value depends only on the row itself.

For a decision based on the value previously read, use an **optimistic check**:

```sql
UPDATE desk_ch38_demo.tickets
SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0
RETURNING ticket_id, revision;
```

If someone already changed the revision, the condition no longer matches and `RETURNING` gives **zero rows**. This holds even when the two updates overlap: after waiting for the lock, PostgreSQL checks the `WHERE` clause again against the new row version. The caller must notice the empty result and decide whether to reload, retry or report a conflict.

## 38.3 What a transaction sees

PostgreSQL normally uses **READ COMMITTED**. Each ordinary `SELECT` sees a snapshot of rows committed *before that statement begins*. Two `SELECT` statements in one transaction can therefore see different values if another transaction commits between them. A transaction does not see another session's uncommitted changes.

With **REPEATABLE READ**, successive ordinary reads in one transaction see the same snapshot (taken when its first query runs, not at `BEGIN`), even when another session commits a change. PostgreSQL's implementation also prevents phantom reads at this level, but **serialization anomalies** can still occur. If this transaction attempts to change a row modified since its snapshot, PostgreSQL rejects it with a serialization failure (SQLSTATE `40001`); the application needs to retry the **entire transaction**, including its reads, not just the failed statement.

**SERIALIZABLE** goes further: the outcome of successfully committed transactions is equivalent to some serial ordering, but some transactions must abort and be retried. Choosing either of these levels means writing that retry loop.

## 38.4 How a lock changes the timing

`SELECT ... FOR UPDATE` locks the selected rows until the transaction ends. Another transaction trying to update or lock the same row may need to wait. `FOR UPDATE NOWAIT` reports an error instead of waiting if it cannot obtain that row lock immediately. We use it below to make a conflict visible.

Do not keep a transaction open while awaiting human input or a slow network call. Long-held locks can increase contention and contribute to deadlocks. PostgreSQL detects a deadlock and aborts one participant with SQLSTATE `40P01`, which is also safe to retry from the start. Locking rows in a consistent order, such as by ascending ID, prevents most deadlocks.

## 38.5 Run the single-session example

[example.sql](./example.sql) creates `desk_ch38_demo` inside a transaction. It increments a revision, undoes that increment at a savepoint, then performs a guarded increment. A second guarded attempt matches no rows. Finally, the outer `ROLLBACK` removes the example schema.

From this chapter's directory, with the **disposable** PostgreSQL 18 database from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md) running:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

The output is `0`, `1`, `0`, `101|1`, then `1`. The second guarded attempt matches no rows and prints nothing.

## 38.6 See two real sessions conflict

One session cannot demonstrate a concurrent write. The [two-session walkthrough](./two-sessions.md) uses **two separate interactive `psql` connections**, with [setup SQL](./setup-sessions.sql) and explicit [cleanup](./cleanup-sessions.sql). It first demonstrates a stale literal overwrite, then shows a row lock refused by `NOWAIT`, and finally contrasts READ COMMITTED with REPEATABLE READ snapshots.

Follow the steps in order and observe the actual results. The setup **commits** a small training table so that both connections can see it, so run the cleanup afterward even if you stop partway.

## 38.7 Lab: keep the correct revision

The [lab](./lab.md) asks you to undo a tentative change with a savepoint, then accept exactly one revision-checked update while protecting another user's ticket. Work in a copy of [starter.sql](./starter.sql) named `answer.sql`, then compare the separate [explained solution](./solution.md) and [reference SQL](./solution.sql). The [checker](./verify.sh) compares the returned rows and the final data.

```sh
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-stale.sql
sh verify.sh unsafe-unscoped.sql
```

The unfinished starter, [stale overwrite](./unsafe-stale.sql) and [unscoped update](./unsafe-unscoped.sql) should exit 1. The checker runs your SQL in one session, so it tests the guard's logic; only the two-session walkthrough shows the behavior under real concurrency.

**Recap:** wrapping a read and a write in a transaction does not by itself prevent a lost update. Use a relative update when the new value depends only on the row, a revision check when a person or program decided based on an earlier read, and `FOR UPDATE` when the decision must happen inside the transaction. Keep transactions short in every case.

[Previous chapter](../37-indexes-and-explain/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../39-connection-pools-and-overload/README.md)

## Further reading

- [Transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html): what each level allows, with worked examples of the re-check after a lock wait.
- [Explicit locking](https://www.postgresql.org/docs/18/explicit-locking.html): row locks and deadlocks.
- [SAVEPOINT](https://www.postgresql.org/docs/18/sql-savepoint.html) and [ROLLBACK TO SAVEPOINT](https://www.postgresql.org/docs/18/sql-rollback-to.html): partial undo.
- [Error codes](https://www.postgresql.org/docs/18/errcodes-appendix.html): the SQLSTATE values worth handling in code.

[Verification record](../../docs/verification/38-transactions-isolation-and-locking.md)
