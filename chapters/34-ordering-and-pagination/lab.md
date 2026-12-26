# Lab — Page through the support queue

The checker loads [nine fixed tickets](./seed.sql). User 1 owns six. User 2 owns a newer ticket, one with a tied timestamp, and one that falls between later creation times. The nullable `reviewed_at` field records when a ticket was reviewed.

Copy [starter.sql](./starter.sql) to `my-queries.sql` and complete it with five `SELECT` statements in this order. The checker creates and seeds `desk_ch34_lab.tickets`. Your answer contains only the queries. Every query must include `WHERE owner_id = 1` and return only `ticket_id`.

1. The first two tickets, `ORDER BY created_at DESC, ticket_id DESC`.
2. The next two, with the **same order** and `LIMIT 2 OFFSET 2`.
3. The next two again, but via **keyset** after `(TIMESTAMP '2026-10-05 09:00:00', 101)`, using `(created_at, ticket_id) < (...)`.
4. The third keyset page, strictly after `(TIMESTAMP '2026-10-03 08:00:00', 105)`. Do not drop ticket 104, which shares that timestamp.
5. The first four tickets by `reviewed_at ASC NULLS LAST, ticket_id ASC`.

| Task | Expected IDs, in order |
| --- | --- |
| First page | 102, 101 |
| Offset page two | 103, 105 |
| Cursor page two | 103, 105 |
| Cursor page three | 104, 106 |
| Reviewed first, NULL last | 104, 102, 106, 101 |

Keep user 2's three tickets out of every result. The checker compares the twelve returned IDs in order, checks that the seed rows are unchanged, and rolls everything back.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

```sh
test -e my-queries.sql || cp starter.sql my-queries.sql
sh verify.sh starter.sql  # expected failure
# Edit my-queries.sql, then run:
sh verify.sh my-queries.sql
sh verify.sh solution.sql
sh verify.sh unsafe-owner.sql
sh verify.sh unsafe-cursor.sql
```

The unfinished starter and the two wrong files should exit 1. The checker runs your SQL as written, so use it only with the disposable database.

Attempt the lab before reading the [explanation](./solution.md), [reference SQL](./solution.sql), [owner-scope mistake](./unsafe-owner.sql) or [cursor mistake](./unsafe-cursor.sql).
