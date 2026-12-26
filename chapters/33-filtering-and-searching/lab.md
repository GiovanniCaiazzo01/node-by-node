# Lab — Search your own tickets without leaking other owners

A support desk has nine tickets. The checker loads them into a disposable `desk_ch33_lab.tickets` table. Some titles contain “invoice” with different letter cases, one title contains a literal percent sign, and a resolved ticket has no note. You will write **five SELECT queries**.

Complete `answer.sql`, a copy of [starter.sql](./starter.sql). The checker creates the schema and sample rows; your file must not contain table creation, inserts, updates, deletes, transaction commands or `psql` backslash commands. Keep your queries in the following order.

## The five questions

1. Which of **owner 1's** tickets are `open` **or** `in_progress`? Return `ticket_id` only, ordered by ID. Parentheses must keep the owner condition outside the OR.
2. Which of **owner 1's** titles contain `invoice`, ignoring case? Return IDs only, ordered by ID. Use `ILIKE`.
3. Which of **owner 1's** tickets were created on October 4 or October 5, 2026? Return IDs only, ordered by ID. Use a half-open window with `TIMESTAMP` bounds: start inclusive, October 6 midnight exclusive.
4. Which of **owner 1's** tickets are `resolved` **and** have no resolution note? Return IDs only, ordered by ID. Use `IS NULL`.
5. Which of **owner 1's** titles contain a **literal percent sign**? Return IDs only, ordered by ID. Use `LIKE` with `ESCAPE '#'` to distinguish a literal `%` from a wildcard.

## What a correct answer returns

The following groups correspond to tasks 1–5:

| Task | Expected ticket IDs |
| --- | --- |
| 1 — owner and active status | 101, 104, 106, 107 |
| 2 — invoice in any letter case | 102, 104, 107, 109 |
| 3 — October 4–5, excluding October 6 midnight | 104, 106 |
| 4 — resolved with missing note | 109 |
| 5 — title includes a literal `%` | 106 |

Ticket **108**, owned by user 2 and in progress, catches a missing pair of parentheses. Ticket **107** falls exactly at midnight on October 6 and must not match the date window.

The [checker](./verify.sh) loads [seed.sql](./seed.sql), runs your answer, compares the result rows and checks that your answer did not change the data.

It reports a setup problem with exit 2, such as a stopped database, and a failed answer with exit 1. Set `VERIFY_SQL_DEBUG=1` to see SQL errors or compare the actual and expected rows.

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
sh verify.sh answer.sql        # expected success after your changes
sh verify.sh starter.sql       # expected failure: incomplete
sh verify.sh solution.sql      # expected success
sh verify.sh unsafe-or.sql     # expected failure: wrong grouping
sh verify.sh unsafe-like.sql   # expected failure: case-sensitive search
```

Run only SQL you trust. Try the lab before opening the [solution explanation](./solution.md), [reference SQL](./solution.sql) or [broken grouping](./unsafe-or.sql) and [broken case-sensitive search](./unsafe-like.sql).
