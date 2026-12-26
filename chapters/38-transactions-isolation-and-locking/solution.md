# Solution — Protect the decision, not just the statement

Compare [solution.sql](./solution.sql) with your attempt at the [lab](./lab.md).

We start with a `SAVEPOINT`, then increment ticket 101. This is a **tentative** write. `ROLLBACK TO SAVEPOINT` undoes it, while preserving the surrounding transaction that the checker opened. Reading revision again should return zero. No extra `BEGIN` or `COMMIT` is needed inside the answer.

Next, the conditional update asks for ticket 101 **and** owner 1 **and** revision 0. The first attempt matches one row and returns `101|1`. The second attempt uses the same old revision. It returns **no rows**, because the first update changed that revision to 1. The empty result is how you detect the conflict; PostgreSQL does not raise an exception just because the `WHERE` condition matched zero rows.

The [stale-write fixture](./unsafe-stale.sql) repeats an absolute assignment without checking the revision and returns one row for an operation that should have failed its optimistic check. The [unscoped fixture](./unsafe-unscoped.sql) changes ticket 102 even though it belongs to another owner; in an application, the owner ID must come from the authenticated user.

The [checker](./verify.sh) runs the answer with ticket 101 owned first by user 1 and then by user 2. The second run checks that the updates respect the owner condition even when the ticket ID and revision match. Ticket 103 shares the original owner and revision, so it also exercises the ticket ID condition. Both runs use a single connection. The [two-session exercise](./two-sessions.md) shows stale decisions, row locks and snapshots with two.

For a simple increment, `SET revision = revision + 1` is often sufficient because the database can compute a new value from the row being updated. When the application must act on a previously observed revision, the guarded `WHERE revision = ...` prevents an out-of-date decision from silently succeeding. A rejected guarded write needs a user-visible conflict policy or a carefully bounded retry that reloads state; repeating the same stale value will fail every time.
