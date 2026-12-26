# Lab — Count tickets without losing or duplicating them

The checker creates `desk_ch36_lab` and loads [seed.sql](./seed.sql): nine tickets for three owners. Owner 1 has ticket IDs 101–104, of which 101 and 102 have the urgent tag, 102 has *two* tags and 103 has *none*. Owner 2 has tickets 105 and 106 with priority 3. Owner 3 has exactly three tickets, all in progress.

Write **six SELECT statements** in `answer.sql`, a copy of [starter.sql](./starter.sql), in this exact order. Do not create tables, write data or include transaction commands. Add deterministic `ORDER BY` where indicated.

1. **Administrative counts.** Return `owner_id, COUNT(*)` for all three owners, sorted by owner ID. This global view is for an authorized administrator.
2. **Per-status counts.** Return `owner_id`, the number of `open` tickets, and the number of `resolved` tickets. Use two `COUNT(*) FILTER` expressions, one for each status. Sort by owner ID. Do not remove `in_progress` tickets from the query's input.
3. **Groups with three or more tickets.** Return `owner_id, COUNT(*)` using `GROUP BY` and `HAVING COUNT(*) >= 3`, sorted by owner ID.
4. **Join counts.** Left-join ticket tags for owner **1**. Return `COUNT(*)` of joined rows and `COUNT(DISTINCT t.ticket_id)` of original tickets, in that order. A ticket with two tags should contribute two joined rows but just one distinct ticket.
5. **Urgent tickets.** Return owner **1**'s `ticket_id` values that have the tag `urgent`. Use a **correlated EXISTS** subquery, matching ticket and tag rows. Sort by ticket ID. Never return owner 2's urgent ticket 105.
6. **Above this owner's average.** Return owner **1**'s ticket IDs with priority greater than the **average priority of owner 1**, using a scalar subquery. Sort by ticket ID. Remember to scope *both* queries to owner 1.

The checker expects exactly these result lines, with no blank separators:

```text
1|4
2|2
3|3
1|2|1
2|1|1
3|0|0
1|4
3|3
5|4
101
102
103
104
```

The checker also verifies that the seed values are unchanged. The [double-counting](./unsafe-double-count.sql) and [global-average](./unsafe-global-average.sql) variants are valid SQL and fail only because their rows are wrong.

The checker exits 1 for a wrong answer and 2 for a setup problem such as a stopped database. Set `VERIFY_SQL_DEBUG=1` to see SQL errors and compare actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-double-count.sql
sh verify.sh unsafe-global-average.sql
```

First try the lab. Then compare your answer with the [explained solution](./solution.md) and [reference SQL](./solution.sql). The checker runs your SQL as written, so use it only with the disposable database.
