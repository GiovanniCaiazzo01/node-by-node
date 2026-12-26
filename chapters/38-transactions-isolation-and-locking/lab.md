# Lab — Undo an attempt, then accept one valid revision

The checker creates `desk_ch38_lab.tickets` inside a transaction. The first run starts with these three rows.

| Ticket | Owner | Revision | Status |
| --- | --- | --- | --- |
| 101 | 1 | 0 | `open` |
| 102 | 2 | 5 | `open` |
| 103 | 1 | 0 | `open` |

The checker owns `BEGIN`, the schema, the seed, and final `ROLLBACK`. Your answer must not create a schema/table or commit a transaction.

Complete `answer.sql`, a copy of [starter.sql](./starter.sql), with these statements **in order**:

1. Create `SAVEPOINT before_attempt`.
2. Tentatively increment the revision of ticket 101 for owner 1, using `SET revision = revision + 1`. Return `ticket_id, revision` (expect `101|1`).
3. `ROLLBACK TO SAVEPOINT before_attempt` to discard that tentative change.
4. Read just `revision` of ticket 101 (expect `0`).
5. Increment ticket 101 again, but only if `ticket_id = 101`, `owner_id = 1` **and** `revision = 0`. Return `ticket_id, revision` (expect `101|1`).
6. Repeat the same guarded update, still expecting revision 0. It should return **no rows**; do not treat that as a SQL exception.
7. Read `ticket_id, revision` for ticket 101 (expect `101|1`).

The checker verifies that tickets 102 and 103 are unchanged and that ticket 101 still belongs to the same owner and is still open. In the first run, the expected result lines are:

```text
101|1
0
101|1
101|1
```

The checker runs the same answer again with ticket 101 owned by user 2. All three updates should return zero rows. The two diagnostic reads return `0` and `101|0`.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-stale.sql
sh verify.sh unsafe-unscoped.sql
```

The [stale-update fixture](./unsafe-stale.sql) wrongly performs an unguarded second update. The [unscoped fixture](./unsafe-unscoped.sql) touches someone else's ticket. Both should exit 1.

**Separate concurrency task:** Complete the [two-session walkthrough](./two-sessions.md). Why can two committed absolute assignments lose an intended increment despite PostgreSQL row locks? Why does a revision guard or relative increment help? Read the [solution](./solution.md) after trying the lab.
