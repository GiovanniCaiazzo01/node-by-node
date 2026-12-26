# 36. Aggregates and subqueries

A support desk can list every ticket. But a team lead also needs answers like “How many tickets are still open?” and “Which tickets are more urgent than this owner's usual requests?” Reading all the rows into JavaScript just to count them would do work that SQL already knows how to do.

This chapter turns many ticket rows into useful summaries with **aggregate functions**, then uses **subqueries** for questions that depend on other query results. We build on [Chapter 35's joins](../35-relationships-and-joins/README.md) and the [NULL rules from Chapter 31](../31-types-constraints-and-null/README.md).

## 36.1 From rows to one answer per group

`COUNT(*)` counts input rows. `AVG(priority)` finds an arithmetic mean. `MIN`, `MAX` and `SUM` similarly compute a value from several rows. These are **aggregate functions**: they take a set of rows and produce a summary.

```sql
SELECT owner_id, COUNT(*) AS ticket_count, ROUND(AVG(priority), 1) AS mean_priority
FROM desk_ch36_demo.tickets
GROUP BY owner_id
ORDER BY owner_id;
```

`GROUP BY owner_id` creates one group for each owner. In our fixed sample, owner 1 has **4** tickets with mean priority **1.5**; owner 2 has **2** tickets with mean priority **3.0**.

With aggregation, an ordinary selected column generally needs to be part of the grouping key. PostgreSQL cannot choose an arbitrary title for a row representing four tickets. Select the grouping columns and calculated summaries instead.

`COUNT(*)` includes rows even if some columns are NULL. `COUNT(column)` ignores NULL values in that column, as do `AVG` and most other aggregates. On an empty input, `COUNT` returns zero; `AVG` returns NULL. A grouped query with no groups returns no group rows. An API that reports an average must therefore decide what to return when there are no tickets.

## 36.2 WHERE, HAVING and FILTER answer different questions

`WHERE` decides which **individual rows** reach the grouping step. `HAVING` decides which **groups** remain after aggregation. For example, a team lead can find owners with at least three tickets:

```sql
SELECT owner_id, COUNT(*) AS ticket_count
FROM desk_ch36_demo.tickets
GROUP BY owner_id
HAVING COUNT(*) >= 3
ORDER BY owner_id;
```

This returns owner 1. A common mistake is putting `COUNT(*) >= 3` in `WHERE`: aggregation has not happened there.

What if the summary needs open and resolved counts side by side? Putting `WHERE status = 'open'` on the query would remove resolved tickets from *all* aggregates. Apply a condition to each aggregate using `FILTER`:

```sql
SELECT owner_id,
       COUNT(*) FILTER (WHERE status = 'open') AS open_count,
       COUNT(*) FILTER (WHERE status = 'resolved') AS resolved_count
FROM desk_ch36_demo.tickets
GROUP BY owner_id
ORDER BY owner_id;
```

Owner 1 has **2 open** and **1 resolved** ticket; owner 2 has **1 open** and **1 resolved**. The remaining ticket for owner 1 is `in_progress`. `FILTER` changes the input to *one aggregate*, not the rows available to the whole query.

## 36.3 Joins can accidentally inflate counts

[Chapter 35](../35-relationships-and-joins/README.md) showed that one ticket can have several tags. When we join owner 1's tickets to their tags, ticket 102 appears **twice**. Ticket 103 has no tags, so a `LEFT JOIN` keeps it as one row with a NULL tag.

```sql
SELECT COUNT(*) AS joined_rows,
       COUNT(DISTINCT t.ticket_id) AS distinct_tickets
FROM desk_ch36_demo.tickets AS t
LEFT JOIN desk_ch36_demo.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
WHERE t.owner_id = 1;
```

The result is `5|4`: five joined rows represent four unique tickets. `DISTINCT` inside `COUNT` removes duplicate ticket IDs **for that aggregate**. It does not change the rows joined for other expressions.

The trick works for counting only. `SUM` and `AVG` over the same joined rows would count ticket 102's values twice, and adding `DISTINCT` to them would wrongly merge different tickets that share a value. In those cases aggregate before joining, or avoid the join altogether, as the next section does.

## 36.4 Ask whether a related row exists

A **subquery** is a query placed inside another query. A **correlated** subquery refers to a value from the surrounding query. `EXISTS` answers whether the inner query returns at least one row.

```sql
SELECT t.ticket_id
FROM desk_ch36_demo.tickets AS t
WHERE t.owner_id = 1
  AND EXISTS (
    SELECT 1
    FROM desk_ch36_demo.ticket_tags AS tt
    JOIN desk_ch36_demo.tags AS g ON g.tag_id = tt.tag_id
    WHERE tt.ticket_id = t.ticket_id AND g.name = 'urgent'
  )
ORDER BY t.ticket_id;
```

This selects **101 and 102**. A join could produce one row per matching tag; `EXISTS` asks only whether a match exists, so it does not duplicate the outer ticket row. The `SELECT 1` expression is conventional: the inner result's *contents* do not matter for `EXISTS`.

Keep the owner condition on the outer query. Without it, the result would include owner 2's urgent ticket 105.

## 36.5 Compare with a calculated value

A subquery that produces a single value is a **scalar subquery**. We can find owner 1's tickets whose priority is above that same owner's average:

```sql
SELECT ticket_id
FROM desk_ch36_demo.tickets
WHERE owner_id = 1
  AND priority > (
    SELECT AVG(priority)
    FROM desk_ch36_demo.tickets
    WHERE owner_id = 1
  )
ORDER BY ticket_id;
```

Owner 1's priorities are 1, 1, 2 and 2. The average is 1.5, so tickets **103 and 104** match. Notice that the subquery must have the **same owner scope**. Without its inner `WHERE owner_id = 1`, the average across all six tickets is 2.0 and neither of those tickets matches `priority > 2.0`. The SQL is valid, but it answers a different question.

A scalar subquery that returns more than one row is a runtime error. An aggregate without `GROUP BY` always returns exactly one row, so it is safe here.

The owner ID is hard-coded only because this is an SQL exercise. In an API it comes from the authenticated user, and summaries across all owners belong behind an administrator check.

## 36.6 Run the demonstration

[example.sql](./example.sql) creates `desk_ch36_demo` with six tickets. Ticket 102 has two tags; ticket 103 has none. It runs all six queries above and then rolls back the schema and rows.

From this directory, against the disposable PostgreSQL 18 database described in [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md):

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

The output should include `1|4|1.5`, `2|2|3.0`, `5|4`, urgent ticket IDs 101 and 102, and above-average IDs 103 and 104. The final `ROLLBACK` removes the schema.

## 36.7 Practice on the same support desk

The [lab](./lab.md) contains six separate queries. Complete `answer.sql`, a copy of [starter.sql](./starter.sql), before comparing the [explained solution](./solution.md) and [reference SQL](./solution.sql). The [checker](./verify.sh) compares the exact ordered output and confirms that your queries left the [seed data](./seed.sql) unchanged.

Two files contain mistakes that are easy to miss in review: [double-counting a joined ticket](./unsafe-double-count.sql) and [using the global average](./unsafe-global-average.sql).

```sh
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-double-count.sql
sh verify.sh unsafe-global-average.sql
```

The starter and both unsafe files should exit 1.

**Recap:** before trusting a summary, ask which rows reached it. `WHERE` limits rows, `FILTER` limits one aggregate, `HAVING` limits groups, and a join can add rows you did not mean to count.

[Previous chapter](../35-relationships-and-joins/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../37-indexes-and-explain/README.md)

## Further reading

- [Aggregate functions](https://www.postgresql.org/docs/18/functions-aggregate.html): the full list and how each treats `NULL` and empty input.
- [GROUP BY and HAVING](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-GROUP): which columns you may select from a grouped query.
- [Aggregate expressions](https://www.postgresql.org/docs/18/sql-expressions.html#SYNTAX-AGGREGATES): `DISTINCT` and `FILTER`.
- [Subquery expressions](https://www.postgresql.org/docs/18/functions-subquery.html): `EXISTS`, `IN` and the `NULL` pitfalls of `NOT IN`.

[Verification record](../../docs/verification/36-aggregates-and-subqueries.md)
