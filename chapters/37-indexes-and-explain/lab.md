# Lab — Find one owner's newest tickets with an index

A support agent needs the three newest tickets for **owner 1**. The [seed](./seed.sql) creates 2,400 tickets in `desk_ch37_lab.tickets` for two owners. The table includes `ticket_id` (primary key), `owner_id`, `created_at`, `status` and `title`. The checker creates the schema and starts a transaction for you.

Before writing the SQL, predict what happens when you sort tickets by `created_at DESC, ticket_id DESC`. Timestamps repeat, so the ID must break ties.

## Your tasks

Complete `answer.sql`, a copy of [starter.sql](./starter.sql), with these two statements, in order:

1. Create a **non-unique B-tree index** named `desk_ch37_owner_queue_idx` on `desk_ch37_lab.tickets`. Use the ordered keys `(owner_id, created_at DESC, ticket_id DESC)`. Do not create a second index just on the primary-key ticket ID.
2. Return only `ticket_id` for `owner_id = 1`, ordered by `created_at DESC, ticket_id DESC` with `LIMIT 3`. Keep the owner filter: ticket 2400 belongs to owner 2.

The expected three output lines are:

```text
2399
2398
2396
```

The checker examines the created index via the PostgreSQL catalog. It verifies the B-tree method, key order and sort directions. It also rejects an extra index on `ticket_id` alone. It does not check the query plan, which can vary.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-id-only.sql
sh verify.sh unsafe-unscoped.sql
```

The starter should fail because it is unfinished. The [ID-only fixture](./unsafe-id-only.sql) returns the correct rows but builds the wrong index. The [unscoped fixture](./unsafe-unscoped.sql) creates the requested index but returns an owner-2 ticket.

**Reflection:** Run the [example](./example.sql) to compare plans before and after building the index. Does PostgreSQL use the new index on your machine? If not, does that alone mean your SQL is incorrect? Consider small-table cost, statistics and the query's `LIMIT`.

Do not put `BEGIN`, `COMMIT`, `ROLLBACK` or schema creation in your answer. The checker owns the transaction. Compare the [explained solution](./solution.md) and [reference SQL](./solution.sql) after attempting the lab.
