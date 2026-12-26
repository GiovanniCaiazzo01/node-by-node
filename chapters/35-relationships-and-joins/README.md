# 35. Relationships and joins

A ticket has an owner, but it may also have several labels. How can we display a ticket with its owner's email and all its labels without copying that information into every ticket row?

The answer is to connect tables with **joins**. We met foreign keys in [Chapter 30](../30-relational-models-and-schemas/README.md). A foreign key protects a relationship when data is written. A join *reads* related rows together.

## 35.1 One user, many tickets

Our `users` table stores each person once. Every ticket has exactly one `owner_id`, which references `users.user_id`. A user may own many tickets. This is a **one-to-many** relationship.

To show the owner's email beside each ticket, match the keys:

```sql
SELECT t.ticket_id, u.email
FROM desk_ch35_demo.tickets AS t
INNER JOIN desk_ch35_demo.users AS u
  ON u.user_id = t.owner_id
ORDER BY t.ticket_id;
```

`t` and `u` are short **aliases** for table names. An `INNER JOIN` keeps pairs of rows only when its `ON` condition is true. Here ticket 101 matches user 1, so the result includes `101|alex@example.test`.

Because every ticket has a required, valid owner in this model, all four tickets match a user. Without a foreign key, an orphan ticket could disappear from this inner-join result. A join does not repair missing relationships.

## 35.2 Many tickets can have many tags

A ticket may have several tags. The same tag can belong to many tickets. That is a **many-to-many** relationship.

Keep the shared data in three tables:

- `tickets` contains the ticket's own fields.
- `tags` contains each tag name once, such as `billing` or `urgent`.
- `ticket_tags` connects one ticket ID and one tag ID.

The `ticket_tags` table is a **junction table**: each row represents one association. Its composite primary key, `PRIMARY KEY (ticket_id, tag_id)`, stops a duplicate association. Two foreign keys require the referenced ticket and tag to exist.

Here is a small illustration:

| Ticket | Connected tags |
| --- | --- |
| 101 | billing, urgent |
| 102 | billing |
| 103 (another owner) | billing, urgent |
| 104 | none |

Compared with a comma-separated list of tag names in a text column, this lets the database check every link.

## 35.3 INNER JOIN versus LEFT JOIN

An inner join through `ticket_tags` and `tags` gives one output row per matching association, not one row per ticket.

```sql
SELECT t.ticket_id, g.name
FROM desk_ch35_demo.tickets AS t
INNER JOIN desk_ch35_demo.ticket_tags AS tt
  ON tt.ticket_id = t.ticket_id
INNER JOIN desk_ch35_demo.tags AS g
  ON g.tag_id = tt.tag_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id, g.name;
```

Ticket 101 appears twice because it has two tags. Ticket 104 has no tag, so it is absent. This **row multiplication** comes from the relationship; the table holds no duplicate ticket. [Chapter 36](../36-aggregates-and-subqueries/README.md) shows how it can corrupt counts.

A `LEFT JOIN` instead keeps every row from its left side. If no right-side row matches, the right-side columns become `NULL`:

```sql
SELECT t.ticket_id, COALESCE(g.name, '(none)') AS tag_name
FROM desk_ch35_demo.tickets AS t
LEFT JOIN desk_ch35_demo.ticket_tags AS tt
  ON tt.ticket_id = t.ticket_id
LEFT JOIN desk_ch35_demo.tags AS g
  ON g.tag_id = tt.tag_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id, g.name NULLS LAST;
```

The expected rows are `101|billing`, `101|urgent`, `102|billing`, and `104|(none)`. `COALESCE` chooses the first non-NULL expression, providing a readable label for an absent tag. It does not change the stored value.

## 35.4 Where you filter can change the meaning

Suppose we want **every ticket owned by user 1**, plus a yes/no answer for whether it has the billing tag (ID 1).

Keep the tag condition in the join:

```sql
SELECT t.ticket_id,
       CASE WHEN tt.ticket_id IS NULL THEN 'no' ELSE 'yes' END AS has_billing
FROM desk_ch35_demo.tickets AS t
LEFT JOIN desk_ch35_demo.ticket_tags AS tt
  ON tt.ticket_id = t.ticket_id AND tt.tag_id = 1
WHERE t.owner_id = 1
ORDER BY t.ticket_id;
```

The answer is `101|yes`, `102|yes`, `104|no`.

If we move `tt.tag_id = 1` into `WHERE` instead, the unmatched ticket 104 disappears: its right-side value is NULL, so the condition is not true. A `WHERE` condition on a right-side column can accidentally undo the row-preserving behavior of a left join.

The owner condition still belongs in `WHERE`, because it decides which left-side rows we want at all. In an API, that owner ID must come from the authenticated user, not from a value the client chooses.

## 35.5 Run the example

Read [example.sql](./example.sql) to see the table definitions and the same queries with fixed data. It includes a final query for finding untagged tickets: use `LEFT JOIN`, then `WHERE tt.ticket_id IS NULL`.

From this chapter directory, run against the **disposable PostgreSQL 18** environment from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md):

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

The script ends with `ROLLBACK`, so it leaves nothing behind.

## 35.6 Practice the joins

Complete `answer.sql`, a copy of [starter.sql](./starter.sql), using the five tasks in [lab.md](./lab.md). The verifier loads [seed.sql](./seed.sql), compares the exact result rows, and uses [assertions.sql](./assertions.sql) to confirm that the database rejects a broken tag link and a repeated one.

Before looking at the [explained solution](./solution.md) and [reference SQL](./solution.sql), try:

```sh
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-inner.sql
sh verify.sh unsafe-scope.sql
```

The two broken files show different mistakes: [unsafe-inner.sql](./unsafe-inner.sql) drops an untagged ticket, and [unsafe-scope.sql](./unsafe-scope.sql) shows another owner's ticket. Both are valid SQL that runs without an error, which is why the checker compares rows.

**Recap:** when you read a join, ask two questions. Can one left-side row match several rows, and so appear several times? Can it match none, and so disappear? The join type and the place you put each condition decide the answers.

[Previous chapter](../34-ordering-and-pagination/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../36-aggregates-and-subqueries/README.md)

## Further reading

- [Joined tables](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-JOIN): inner, left, right and full joins, including `ON` versus `WHERE`.
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html): foreign keys and composite primary keys.
- [COALESCE and CASE](https://www.postgresql.org/docs/18/functions-conditional.html): conditional expressions.

[Verification record](../../docs/verification/35-relationships-and-joins.md)
