# Lab — Change only the intended tickets

The checker creates a `desk_ch32_lab.tickets` table and a protected existing ticket: ID **200**, owner **3**, title `Existing queue ticket`, status `open`. You must leave this ticket unchanged.

Complete `answer.sql`, a copy of [starter.sql](./starter.sql). Do not create the table/schema or include transaction commands; the checker owns them.

## Your tasks, in this order

1. `INSERT` ticket 201 for owner 1, title `Password reset`, omitting status. `RETURNING ticket_id, status`.
2. `INSERT` ticket 202 for owner 2, title `Refund request`, also omitting status. Return its ID and status.
3. `SELECT ticket_id, title, status` for owner 1, ordered by ticket ID.
4. `UPDATE` ticket 201 to `in_progress`, matching its ID **and** owner 1. Return ID and status.
5. Try to update ticket 200 to `resolved` using the **wrong** owner 1. Return ID; no rows should appear.
6. Try to delete ticket 202 using the **wrong** owner 1. Return ID; no rows should appear.
7. `DELETE` ticket 202 using its correct owner 2. Return its ID.

Use explicit column lists for inserts. Every update and delete must restrict both the ticket and the owner ID.

The reference produces these lines in order (the two wrong-owner operations emit no lines):

```text
201|open
202|open
201|Password reset|open
201|in_progress
202
```

The final state should contain only unchanged ticket 200 and updated ticket 201.

The checker reports a setup problem with exit 2, such as a stopped database, and a failed answer with exit 1. Set `VERIFY_SQL_DEBUG=1` to see SQL errors or compare the actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql                # expected success after your changes
sh verify.sh starter.sql               # expected failure: incomplete
sh verify.sh solution.sql              # expected success
sh verify.sh unsafe-broad-update.sql   # expected failure: UPDATE without WHERE
```

Try the lab before reading the [solution](./solution.md) and [reference SQL](./solution.sql). Run only SQL you trust.
