# Solution — Narrow the write and inspect the result

Compare [solution.sql](./solution.sql) after attempting the [lab](./lab.md).

The two `INSERT` statements name their destination columns. They omit `status` deliberately, so PostgreSQL supplies `open`. Both return the actual saved ID and status.

The `SELECT` reads only user 1's ticket and orders the result. The first `UPDATE` uses both `ticket_id = 201` and `owner_id = 1`, so it changes only that record and returns `in_progress`.

The next `UPDATE` tries to change ticket 200 with owner 1, but its actual owner is 3. The wrong-owner `DELETE` similarly leaves ticket 202 alone. Both operations affect zero rows and produce no `RETURNING` output. Zero rows is not an exception; application code must decide what it means.

The last `DELETE` matches owner 2 and ticket 202, returning the removed ID. Ticket 200 stays `open`, while ticket 201 is `in_progress`.

Compare the [deliberately unsafe file](./unsafe-broad-update.sql): it removes the `UPDATE` predicate and modifies all tickets. The [SQL assertions](./assertions.sql) catch the changed protected row, and the [checker](./verify.sh) also rejects its extra `RETURNING` rows. In a real API, the owner ID must come from the authenticated user, not from a request field.
