# 33. Filtering and searching

An administrator wants to find invoice tickets. A user wants only their own open tickets. Both sound like simple searches, but a missing pair of parentheses can quietly return someone else's records.

A **filter** is a condition that decides which rows a query keeps. We already used `WHERE` in [Chapter 32](../32-crud-and-returning/README.md). Now we will combine conditions, search text, select a time range and handle missing values without widening a user's view of the support desk.

## 33.1 WHERE keeps rows whose condition is true

A condition can compare values with `=`, `<>`, `<` or `>=`. A query can combine conditions with `AND`, `OR` and `NOT`.

Suppose user 1 wants tickets that are either open or in progress:

```sql
SELECT ticket_id
FROM desk_ch33_demo.tickets
WHERE owner_id = 1
  AND (status = 'open' OR status = 'in_progress')
ORDER BY ticket_id;
```

The parentheses say that **both statuses belong to the same owner filter**. PostgreSQL evaluates `AND` before `OR`, so removing the parentheses changes the meaning:

```sql
-- Incorrect: in-progress tickets from ANY owner can match.
WHERE owner_id = 1 AND status = 'open'
   OR status = 'in_progress'
```

Think of the incorrect condition as `(owner = 1 AND open) OR in_progress`. The [example](./example.sql) demonstrates the difference using a ticket owned by user 2. A result that happens to look right for today's rows may still be wrong for the next row inserted.

This bug leaks data, and it is easy to miss in review because the query runs without errors. When every branch tests the same column, you can avoid the `OR` completely:

```sql
WHERE owner_id = 1 AND status IN ('open', 'in_progress')
```

## 33.2 Search text with LIKE and ILIKE

Equality checks for one entire string. Pattern matching finds text that follows a pattern.

```sql
WHERE owner_id = 1 AND title ILIKE '%invoice%'
```

`ILIKE` is PostgreSQL's case-insensitive version of `LIKE`. It finds `invoice`, `INVOICE` and `Invoice`, while `LIKE '%invoice%'` finds only the first.

Two special characters have meanings in patterns:

| Character | What it matches |
| --- | --- |
| `%` | Zero or more characters |
| `_` | Exactly one character |

The pattern `'%invoice%'` means “invoice somewhere in the title.” `'invoice%'` means “invoice at the beginning.” Neither operator handles typos or ranks results by relevance.

What if the ticket title contains a literal percentage sign? Select an explicit escape character:

```sql
WHERE title LIKE '%#%%' ESCAPE '#'
```

Here the first and last `%` are wildcards, while `#%` means a **literal percent sign**. You can use `#_` to match a literal underscore. The lab includes `Discount_100%` to make this difference visible.

In an API, never concatenate the user's search text into the SQL string. Pass it as a bound parameter through a driver such as `pg`. That prevents SQL injection, but `%` and `_` inside the parameter still act as wildcards. If users expect a literal search, escape those characters too.

## 33.3 Select a time window

To find tickets created during October 4 and 5, write an **inclusive lower bound** and an **exclusive upper bound**:

```sql
WHERE created_at >= TIMESTAMP '2026-10-04 00:00:00'
  AND created_at <  TIMESTAMP '2026-10-06 00:00:00'
```

A ticket created exactly at midnight on October 6 is excluded. This is a **half-open interval**, written informally as `[start, end)`. It works without guessing the last possible fraction of a second on October 5.

`BETWEEN` includes **both endpoints**. It can be useful for integer ranges, but using it with the start of the next day would include that midnight row. This chapter uses `timestamp without time zone` with fixed literals, so the results are the same on every machine. For real events, such as when a ticket was created, prefer `timestamptz`, which records an exact moment. "October 4" then starts at a different moment in each time zone, so the query must say which one it means.

## 33.4 Missing values need IS NULL

A missing resolution note has the SQL value `NULL`. As [Chapter 31](../31-types-constraints-and-null/README.md) showed, `resolved_note = NULL` is unknown rather than true, so `WHERE` drops the row. To find resolved tickets whose note is still missing:

```sql
WHERE status = 'resolved' AND resolved_note IS NULL
```

In the lab data, ticket 109 is resolved without a note. A comparison with `= NULL` would miss it.

## 33.5 Run and inspect the example

[example.sql](./example.sql) builds a tiny table, then shows a correctly grouped owner filter and its incorrect counterpart, a case-insensitive invoice search, a date window, a missing-note check, and a literal-percent search. Each query labels its result. The script ends in `ROLLBACK`, which removes the demo schema.

With the [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md) database running and `DESK_PG_PASSWORD` set, run this from the chapter directory:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

| Query | Ticket IDs |
| --- | --- |
| Grouped owner filter | 101, 104 |
| Incorrect ungrouped filter | 101, 104, 105 |
| Case-insensitive invoice | 103 |
| Half-open time window | 101, 104 |
| Missing resolution note | 101, 104 |
| Literal percent | 104 |

Ticket 105 belongs to user 2. The missing parentheses exposed it.

## 33.6 Practice: five searches, one protected owner boundary

Try the independent [lab](./lab.md) in a copy of [starter.sql](./starter.sql) named `answer.sql` before looking at the [explained solution](./solution.md) and [reference SQL](./solution.sql). The lab seeds nine tickets and asks for five small SELECT queries. Two incorrect versions show common mistakes: [missing parentheses](./unsafe-or.sql) and a [case-sensitive search](./unsafe-like.sql).

The [checker](./verify.sh) loads [seed.sql](./seed.sql), compares the results of your five queries with the expected ticket IDs, and rolls back.

```sh
sh verify.sh answer.sql          # expected success after your changes
sh verify.sh starter.sql         # expected failure: incomplete
sh verify.sh solution.sql        # expected success
sh verify.sh unsafe-or.sql       # expected failure: wrong grouping
sh verify.sh unsafe-like.sql     # expected failure: case-sensitive search
```

**Recap:** put parentheses around any `OR` that sits next to an owner filter, or use `IN`. Treat `%` and `_` in search text as wildcards unless you escape them. Write time ranges as `>= start AND < end`.

[Previous chapter](../32-crud-and-returning/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../34-ordering-and-pagination/README.md)

## Further reading

- [Pattern matching](https://www.postgresql.org/docs/18/functions-matching.html): `LIKE`, `ILIKE` and `ESCAPE`.
- [Operator precedence](https://www.postgresql.org/docs/18/sql-syntax-lexical.html#SQL-PRECEDENCE): why `AND` binds before `OR`.
- [Date/time types](https://www.postgresql.org/docs/18/datatype-datetime.html): `timestamp` and `timestamptz`.
- [node-postgres: parameterized queries](https://node-postgres.com/features/queries): passing search text safely.

[Verification record](../../docs/verification/33-filtering-and-searching.md)
