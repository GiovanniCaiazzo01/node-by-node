# 37. Indexes and EXPLAIN

The support desk displays each user's newest tickets first. The query returns only three rows, but does PostgreSQL have to inspect many tickets to find them? An **index** can help locate and order rows. Before adding one, we need to understand how PostgreSQL plans to answer the query.

We will read a basic `EXPLAIN` plan, create a B-tree index for one query, and compare the plans before and after.

## 37.1 The query comes before the index

In [Chapter 34](../34-ordering-and-pagination/README.md), we gave each owner a predictable newest-first list:

```sql
SELECT ticket_id
FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;
```

The `owner_id` condition selects the user's records. The two ordering columns break timestamp ties with a unique ticket ID. The `LIMIT` keeps only the first three results; it does not guarantee that the database reads only three table rows.

This lesson's generated fixture has 2,400 tickets, with owners 1 and 2. Owner 1's first three ticket IDs are **2399, 2398 and 2396**.

## 37.2 What EXPLAIN is telling us

A **query plan** is the sequence of steps PostgreSQL chooses for a statement. `EXPLAIN` shows the planned steps without executing a plain `SELECT`:

```sql
EXPLAIN
SELECT ticket_id
FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;
```

The output is a tree: read its lower steps as the source of rows and the upper steps as operations on those rows.

You may see a **Seq Scan**, which reads table pages in sequence, followed by a **Sort** and a **Limit**. An **Index Scan** reads through an index to locate rows; a **Bitmap Index Scan** may instead help locate many qualifying table rows. The actual nodes depend on table contents, statistics, PostgreSQL settings and the planner's cost estimates.

The `cost` fields are *planner estimates in internal units*, not milliseconds. The displayed `rows` value without `ANALYZE` is an estimate, not a measurement. Do not declare a plan slow merely because it contains a sequential scan.

## 37.3 Measure the executed SELECT

For an actual run, use:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT ticket_id
FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;
```

`ANALYZE` executes the statement and adds actual row counts and timing. `BUFFERS` reports how many blocks were found in PostgreSQL's cache or read from outside it. PostgreSQL 18 includes it automatically with `ANALYZE`; older versions need the explicit option. Timings change with cache state, other work and hardware. Block counts are usually steadier, which makes them a good first thing to compare.

**Important difference:** `EXPLAIN ANALYZE` *executes* the statement even if it is an `UPDATE` or `DELETE`. To measure a write, wrap it in a transaction and `ROLLBACK`. Even then it takes real locks while it runs.

## 37.4 Make an index for this access pattern

A **B-tree index** stores sortable keys. The following index starts with the equality filter, then follows the requested newest-first order:

```sql
CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_demo.tickets (owner_id, created_at DESC, ticket_id DESC);
```

The first key, `owner_id`, groups entries by owner. Within one owner, `created_at` and `ticket_id` order the records. PostgreSQL can consider this index when finding the first few matching rows.

This is a **multicolumn** index, because it has more than one key column. Its leftmost keys matter most: a query that filters only on `created_at` gets little help from it, although PostgreSQL 18 can sometimes use a *skip scan* when the leading column has few distinct values.

PostgreSQL can also read a B-tree backward. An index on `(owner_id, created_at, ticket_id)` would serve this query just as well, because both sort columns run in the same direction. `DESC` becomes necessary when a query mixes directions, such as `created_at DESC, ticket_id ASC`.

The table already has a primary-key index on `ticket_id`. Creating another index on `ticket_id` alone would duplicate it. PostgreSQL does **not** create an index for the referencing side of a foreign key, though, so columns such as `owner_id` or `ticket_tags.tag_id` often need one.

Indexes are not free. They take storage, and every insert and many updates must maintain them. PostgreSQL can prefer a sequential scan for small tables or broad queries even when a useful index exists.

Building an index also has a cost. A plain `CREATE INDEX` blocks writes to the table until it finishes. On a busy table, use `CREATE INDEX CONCURRENTLY`, which takes longer and cannot run inside a transaction block.

## 37.5 Compare the plans before and after

Read [example.sql](./example.sql). It creates a disposable schema, generates 2,400 fixed ticket rows and runs `ANALYZE` to gather planner statistics. It then runs `EXPLAIN (ANALYZE, BUFFERS)` on the owner-scoped query **before** and **after** adding the index.

`ANALYZE` here is the PostgreSQL command for collecting table statistics. It is different from `EXPLAIN ANALYZE`, which actually runs and measures the query.

From this chapter directory, with the disposable Chapter 29 PostgreSQL 18 database running:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

Compare the scan nodes, estimated and actual rows, sorting and buffer counts. With only 2,400 rows, PostgreSQL may reasonably keep a sequential scan in both plans, and the timing difference may be noise. To see the index matter, raise the row count in `generate_series` and run the file again.

The example ends with `ROLLBACK`, which removes its schema.

## 37.6 Practice: index the right query, not just the table

The [lab](./lab.md) asks you to create the owner-queue index and return the three newest tickets for owner 1. Complete `answer.sql`, a copy of [starter.sql](./starter.sql), before opening the [explained solution](./solution.md) and [reference SQL](./solution.sql).

The [checker](./verify.sh) uses the deterministic [seed](./seed.sql). It compares the three returned IDs and reads the index definition from PostgreSQL's system catalog. It does not require a particular plan or execution time, because those depend on your machine and data.

Compare a [redundant ID-only index](./unsafe-id-only.sql) and an [unscoped newest-tickets query](./unsafe-unscoped.sql). The first does not meet the lab's index definition. The second displays somebody else's ticket 2400, even though its index is correct.

```sh
sh verify.sh answer.sql   # expected success after your changes
sh verify.sh starter.sql
sh verify.sh solution.sql
sh verify.sh unsafe-id-only.sql
sh verify.sh unsafe-unscoped.sql
```

The starter and both unsafe files should exit 1.

**Recap:** start from the query. Put equality columns first in the index, then the sort columns, and let `EXPLAIN ANALYZE` tell you whether PostgreSQL uses it on data the size of yours.

[Previous chapter](../36-aggregates-and-subqueries/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../38-transactions-isolation-and-locking/README.md)

## Further reading

- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html): how to read plan trees, costs and actual row counts.
- [Multicolumn indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html): leading columns and skip scan.
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html): backward scans and mixed sort directions.
- [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html): locking and `CONCURRENTLY`.

[Verification record](../../docs/verification/37-indexes-and-explain.md)
