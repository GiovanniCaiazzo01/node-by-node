# 32. CRUD and RETURNING

When a support agent opens a ticket or changes its status, how do we know which row changed? A write can affect no rows, one row, or more rows than intended. PostgreSQL's `RETURNING` clause lets us observe the affected records.

The four basic data operations are **create, read, update, delete** (CRUD). This chapter uses the Support Desk tickets from [Chapter 31](../31-types-constraints-and-null/README.md), without requiring a web framework.

## 32.1 INSERT creates a ticket

`INSERT` adds a row. Name the destination columns explicitly rather than relying on table column order.

```sql
INSERT INTO desk_ch32_demo.tickets (ticket_id, owner_id, title)
VALUES (101, 1, 'Cannot sign in')
RETURNING ticket_id, status;
```

Our demonstration table gives `status` a default of `open`. With the `psql` options used below, the command prints `101|open`. The database reports the stored row, including the default we omitted. That saves a second query, and it matters even more when the database also generates the ID.

## 32.2 SELECT reads matching rows

`SELECT` reads the columns you ask for. Use `WHERE` to narrow the rows, and `ORDER BY` to choose a predictable order.

```sql
SELECT ticket_id, title, status
FROM desk_ch32_demo.tickets
WHERE owner_id = 1
ORDER BY ticket_id;
```

Without `ORDER BY`, SQL does not promise any particular order. Chapter 33 covers richer conditions.

## 32.3 UPDATE changes matching rows

`UPDATE` changes existing records. Without `WHERE` it can change **every** row in the table. To change one known ticket:

```sql
UPDATE desk_ch32_demo.tickets
SET status = 'in_progress'
WHERE ticket_id = 101 AND owner_id = 1
RETURNING ticket_id, status;
```

The result is `101|in_progress` if the ticket belongs to that owner. A wrong owner ID matches no row, so `RETURNING` produces no row. **Zero affected rows is not an error.** If your code does not look at the result, it will report success for a change that never happened.

The owner condition is only as good as the ID you put in it. An API must take that ID from the authenticated user, never from a field the client sends.

## 32.4 DELETE removes matching rows

`DELETE` has the same important risk: without `WHERE`, it can remove all rows.

```sql
DELETE FROM desk_ch32_demo.tickets
WHERE ticket_id = 102 AND owner_id = 2
RETURNING ticket_id;
```

The result contains the ID of each deleted row. `RETURNING` shows the new values after an `INSERT` or `UPDATE`, and the removed values after a `DELETE`. PostgreSQL 18 can also show both sides of an update:

```sql
RETURNING ticket_id, old.status AS was, new.status AS now;
```

Earlier versions do not support `old` and `new` here.

## 32.5 Run the example

Read [example.sql](./example.sql). It creates a demonstration schema, inserts two tickets, reads them, changes one, attempts a wrong-owner change, deletes one and checks what remains. Everything is wrapped in `BEGIN` and `ROLLBACK`.

With the [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md) database running and `DESK_PG_PASSWORD` set, run this from the chapter directory:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

Expected output:

```text
101|open
102|open
101|Cannot sign in|open
101|in_progress
102
101|in_progress
```

Seven statements return data, but there are only six lines. The update with the wrong owner matched nothing, so it printed nothing.

## 32.6 Practice the safe scope of writes

Try [lab.md](./lab.md) with a copy of [starter.sql](./starter.sql) named `answer.sql` before opening the [explained solution](./solution.md) and [reference SQL](./solution.sql). The checker adds a ticket you must not change, runs your statements, and compares both their output and the [final state](./assertions.sql) with what the lab expects.

```sh
sh verify.sh answer.sql                # expected success after your changes
sh verify.sh starter.sql               # expected failure: incomplete
sh verify.sh solution.sql              # expected success
sh verify.sh unsafe-broad-update.sql   # expected failure: UPDATE without WHERE
```

**Recap:** the `WHERE` clause decides how much an `UPDATE` or `DELETE` changes. `RETURNING` tells you what it did change, and an empty result is an answer your code must handle.

[Previous chapter](../31-types-constraints-and-null/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../33-filtering-and-searching/README.md)

## Further reading

- [Data manipulation](https://www.postgresql.org/docs/18/dml.html): inserting, updating and deleting rows.
- [Returning data from modified rows](https://www.postgresql.org/docs/18/dml-returning.html): including `old` and `new`.
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html), [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) and [DELETE](https://www.postgresql.org/docs/18/sql-delete.html): full syntax.

[Verification record](../../docs/verification/32-crud-and-returning.md)
