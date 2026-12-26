# Solution — The order and the cursor must agree

Compare [solution.sql](./solution.sql) with your [lab](./lab.md) attempt.

**First page.** Both the creation time and ID sort descending. Tickets 102 and 101 have the newest creation time among owner 1's tickets, so the larger ID comes first. The owner-2 ticket 900 has an even newer creation time but is excluded by `WHERE owner_id = 1`. The [incorrect owner-scope file](./unsafe-owner.sql) omits that filter and exposes ticket 900.

**Offset page two.** `OFFSET 2` skips 102 and 101. The next tickets are 103 and 105. This works for an unchanged dataset, but an insertion ahead of the first page can move the boundary.

**Cursor page two.** The last row on page one is the pair `(TIMESTAMP '2026-10-05 09:00:00', 101)`. For a descending order on both non-null fields, `(created_at, ticket_id) < (...)` gives 103 and 105, without skipping a count of rows.

**Cursor page three.** Continue after ticket 105 at `2026-10-03 08:00:00`. Ticket 104 has the same timestamp but a smaller ID and must remain in the next page. Ticket 106 follows. The [bad cursor file](./unsafe-cursor.sql) compares only the timestamps and therefore drops 104.

**Nullable order.** Known `reviewed_at` values sort earliest first: 104, 102 and 106. `NULLS LAST` puts missing review times afterward; `ticket_id ASC` selects 101 first among the missing values. That yields 104, 102, 106, 101.

User 2's tickets sit at positions where they would show up on every page if a query skipped the owner filter, so a missing `WHERE` changes the output. In an API, treat the cursor as client input: validate it, pass its values as query parameters, and take the owner from the authenticated user rather than from the cursor.
