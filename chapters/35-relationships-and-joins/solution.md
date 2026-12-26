# Solution — Follow the relationships, not the appearance of the rows

Review [solution.sql](./solution.sql) after attempting the [lab](./lab.md).

**1. Owner.** Join `tickets.owner_id` to `users.user_id`. One matching user gives each ticket its email. We keep `WHERE t.owner_id = 1` because the task is to read only one user's tickets. A join alone does not enforce access control.

**2. Optional tags.** First left-join the junction table, then left-join the tag names. Ticket 101 has **two matching links**, so it appears twice. Ticket 104 has **no matching links**, so its right-side columns are NULL. `COALESCE(g.name, '(none)')` gives us a readable display value. If we used inner joins, ticket 104 would disappear.

**3. Billing.** Join through `ticket_tags` to the `billing` row and filter owner 1. Ticket 103 also has the billing tag, but it belongs to user 2, so it must not appear. Joining to a tag says nothing about who owns the ticket.

**4. Preserve the no case.** We want one answer per owner-1 ticket. Left-join `ticket_tags` with `AND tt.tag_id = 1` in the `ON` clause, so an unmatched ticket still gets a row. `CASE WHEN tt.ticket_id IS NULL` reports `no`; otherwise it reports `yes`. Ticket 104 has no tags, and ticket 105 has only the urgent tag. Both return `no`. Placing `tt.tag_id = 1` in `WHERE` would remove both rows.

**5. Find no links.** A left join to `ticket_tags` gives NULL on the right for an untagged ticket. Restrict the left-side owner to user 1 and require `tt.ticket_id IS NULL`. This returns 104. Ticket 105 has a tag link, and ticket 106 belongs to user 2.

The [unsafe inner-join file](./unsafe-inner.sql) uses an inner join in step 2, omitting ticket 104. The [unsafe owner-scope file](./unsafe-scope.sql) omits `t.owner_id = 1` from step 3, exposing ticket 103. The checker catches both by comparing exact output.

A junction table's two foreign keys ensure its ticket and tag exist, while its composite primary key prohibits repeated pairs. Those constraints protect the data model. Deciding which user may read a ticket is still the job of the query and the API code around it.
