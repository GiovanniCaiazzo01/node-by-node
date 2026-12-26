# Lab — See every ticket, even without tags

The checker creates the `desk_ch35_lab` schema and loads [three users, six tickets, three tags and six connections](./seed.sql). User **1** has an untagged ticket (104) and a ticket tagged only `urgent` (105). User **2** has a billing ticket (103) and an untagged ticket (106).

Write **five queries** in `answer.sql`, a copy of [starter.sql](./starter.sql). Do not create tables, seed rows or add transaction statements. Use table aliases and explicit `ORDER BY` for every query.

1. **One-to-many owner:** return `ticket_id, email` for all user **1** tickets, joining `tickets` to `users`. Sort by ticket ID.
2. **Left join:** return `ticket_id, COALESCE(tag.name, '(none)')` for user **1**, including untagged ticket 104. Sort by ticket ID, then tag name (`NULLS LAST`). Keep ticket 101's two tags as two rows.
3. **Billing tickets:** return only `ticket_id` for user **1** tickets linked to the tag named `billing`, sorted by ticket ID. Use joins and explicitly keep the owner filter; user 2 has a billing ticket too.
4. **Billing yes/no:** return `ticket_id` and a text value `yes` or `no` for **each** user 1 ticket. Use a `LEFT JOIN` to `ticket_tags` with the billing tag ID 1 restricted in its **ON** clause, plus `CASE`. Sort by ticket ID and include tickets 104 and 105 with `no`.
5. **Untagged:** return `ticket_id` for user 1 tickets with **no** `ticket_tags` rows. Use a `LEFT JOIN` and a null check, sorted by ticket ID.

The correct `psql -A -t` output, in five groups, contains these lines (no blank lines separate the groups):

```text
101|alex@example.test
102|alex@example.test
104|alex@example.test
105|alex@example.test
101|billing
101|urgent
102|billing
104|(none)
105|urgent
101
102
101|yes
102|yes
104|no
105|no
104
```

A correct solution keeps both of user 2's tickets out of every answer, keeps untagged ticket 104, and returns one row per ticket where the task asks for it. The checker also verifies that your queries left the seed unchanged.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-inner.sql
sh verify.sh unsafe-scope.sql
```

The starter and both unsafe files should exit 1. The checker runs your SQL as written, so use it only with the disposable Chapter 29 database.

Attempt the work before viewing [solution.md](./solution.md), [solution.sql](./solution.sql), [unsafe-inner.sql](./unsafe-inner.sql) or [unsafe-scope.sql](./unsafe-scope.sql).
