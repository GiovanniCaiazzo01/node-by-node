# 34. Ordering and pagination

The support desk has more tickets than fit on one screen. We can fetch ten at a time, but how do we keep their order predictable? What happens if somebody creates a ticket between two page requests?

We will compare **offset pagination**, which skips a number of rows, with **keyset pagination**, which resumes after a known row. Both need a well-defined order.

## 34.1 Choose an order that breaks ties

The [previous chapter](../33-filtering-and-searching/README.md) selected matching tickets. To display owner 1's newest tickets first, we might write:

```sql
SELECT ticket_id, created_at
FROM desk_ch34_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC;
```

`DESC` means descending order, here newest first. But tickets 101 and 102 have exactly the same timestamp. PostgreSQL need not order tied rows the same way on every query. Add a **tie-breaker**: a unique ID to order tickets with identical times.

```sql
ORDER BY created_at DESC, ticket_id DESC
```

On our six owner-1 sample tickets, this order gives **102, 101, 103, 105, 104, 106**. The two fields together define one order: timestamps are non-null, and ticket IDs are unique. Keep `WHERE owner_id = 1` on *every* page; sorting alone cannot protect a user's private tickets. In an API, the owner comes from authenticated identity, not a request parameter.

## 34.2 Numbered pages with LIMIT and OFFSET

`LIMIT` caps the number of rows returned. `OFFSET` skips rows:

```sql
SELECT ticket_id
FROM desk_ch34_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 2 OFFSET 2;
```

The first page contains 102 and 101. Skipping two yields page two: **103 and 105**.

This is simple for numbered pages, but PostgreSQL still has to produce and discard every skipped row, so deep pages get slower. [Chapter 37](../37-indexes-and-explain/README.md) shows how to inspect that work.

There is a second problem even when the sort is deterministic. After the first page is read, a newer ticket **107** arrives. The order becomes **107, 102, 101, 103, 105, 104, 106**. An offset of two now returns **101 and 103**. Ticket 101 has appeared on both pages. A unique tie-breaker prevents ambiguous ties; it does not freeze a changing table.

## 34.3 Continue after a row with a keyset cursor

A **cursor** here means the last sorting values from a page, not a database server cursor. The first page ends at ticket 101, created at `2026-10-05 09:00:00`. To get the rows *after* it in descending order, compare both values:

```sql
SELECT ticket_id
FROM desk_ch34_demo.tickets
WHERE owner_id = 1
  AND (created_at, ticket_id) <
      (TIMESTAMP '2026-10-05 09:00:00', 101)
ORDER BY created_at DESC, ticket_id DESC
LIMIT 2;
```

This returns **103 and 105**. PostgreSQL compares the two fields from left to right: the timestamp first and, when timestamps tie, the ID.

To continue after ticket 105, use `(TIMESTAMP '2026-10-03 08:00:00', 105)`. The next page is **104 and 106**. Ticket 104 shares the timestamp with 105. Comparing *only* the timestamp with `<` would incorrectly skip 104. The [lab](./lab.md) includes a broken example of that bug.

Both cursor columns are `NOT NULL` in our model. A row comparison involving `NULL` can evaluate to unknown and silently drop rows, so a nullable sort column needs a different design. A cursor is also only valid for the filter and sort order that produced it.

One trap is specific to Node.js. PostgreSQL timestamps have microsecond precision, but `pg` returns them as JavaScript `Date` objects, which keep only milliseconds. A cursor built from a `Date` can therefore repeat or skip rows near the page boundary. Select the cursor timestamp as text (`created_at::text`), or store it with millisecond precision.

A new ticket that sorts *ahead* of the cursor does not shift the continuation as it does with offsets. Keyset pagination is still not a snapshot: if a row's sort key changes between requests, it can move to a page you have already read or appear twice. You also give up jumping straight to page 50.

## 34.4 Make NULL placement explicit

Some tickets have not yet been reviewed and have `reviewed_at = NULL`. Here we decide to show known review dates first:

```sql
SELECT ticket_id
FROM desk_ch34_demo.tickets
WHERE owner_id = 1
ORDER BY reviewed_at ASC NULLS LAST, ticket_id ASC
LIMIT 4;
```

The fixed sample returns **104, 102, 106, 101**. The known review times appear earliest first, then the first unreviewed ticket. PostgreSQL has default null placement depending on sort direction; `NULLS LAST` expresses our choice directly. This is a different ordering from the creation-time cursor.

## 34.5 Run the example

[example.sql](./example.sql) creates a temporary training schema, runs both forms of page two, inserts ticket 107 and repeats them. Look for `offset_after|101`, which repeats a ticket from page one, while `cursor_after` still returns 103 and 105.

Run from this directory with the disposable PostgreSQL 18 environment of [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md):

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

The new ticket is inserted in the same transaction, which makes the demonstration repeatable. The final `ROLLBACK` removes the schema.

## 34.6 Practice the page boundaries

Complete [starter.sql](./starter.sql) following the five tasks in [lab.md](./lab.md), before comparing [solution.md](./solution.md) and [solution.sql](./solution.sql). The [checker](./verify.sh) compares the result pages, checks the unchanged [seed data](./seed.sql) with [assertions.sql](./assertions.sql), then verifies that rollback removed the lab schema. The last two files are wrong on purpose: an [unscoped owner query](./unsafe-owner.sql) and a [broken cursor](./unsafe-cursor.sql).

```sh
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-owner.sql
sh verify.sh unsafe-cursor.sql
```

The starter and both wrong files should fail with exit 1. Exit 2 means the checker could not reach the database.

**Recap:** use `OFFSET` when users need numbered pages and the list is short. Use keyset pagination for feeds, exports and deep lists. Either way, end the sort with a unique column.

[Previous chapter](../33-filtering-and-searching/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../35-relationships-and-joins/README.md)

## Further reading

- [Sorting rows](https://www.postgresql.org/docs/18/queries-order.html): sort direction and `NULLS FIRST` / `NULLS LAST`.
- [LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html): why a stable order matters and what a large offset costs.
- [Row-wise comparison](https://www.postgresql.org/docs/18/functions-comparisons.html#ROW-WISE-COMPARISON): the exact rules behind the cursor condition.

[Verification record](../../docs/verification/34-ordering-and-pagination.md)
