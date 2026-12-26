# Solution — Match the index to the access pattern

Compare your attempt with [solution.sql](./solution.sql) after completing the [lab](./lab.md).

The query first restricts rows to `owner_id = 1`. It then sorts by newest `created_at`, breaking equal timestamps by the unique `ticket_id`. The first returned IDs are 2399, 2398 and 2396. Ticket 2400 belongs to owner 2 and must not appear.

The index keys follow the same access pattern:

```sql
CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_lab.tickets (owner_id, created_at DESC, ticket_id DESC);
```

The leading equality key lets PostgreSQL consider finding one owner's entries. The other keys can support newest-first retrieval. However, the planner may choose a sequential scan and sort instead. That is a cost decision, not a mistake in your SQL.

The [ID-only index fixture](./unsafe-id-only.sql) repeats an index on `ticket_id`, even though the primary key already provides one. Its query returns the right rows, but it does not build the index requested for the owner-and-time access pattern. The checker inspects the catalog to catch this, rather than merely comparing rows.

The [unscoped fixture](./unsafe-unscoped.sql) builds the right index and then omits `WHERE owner_id = 1`. The newest global ticket is 2400, which is private to owner 2. An index makes a query faster; it never decides which rows the caller may see.

An index on `(owner_id, created_at, ticket_id)` would also serve this query, because PostgreSQL can read it backward. The checker insists on `DESC` so that there is one definition to compare against.
