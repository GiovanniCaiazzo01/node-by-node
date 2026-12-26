# Solution — Summarize the intended rows

Read [solution.sql](./solution.sql) after attempting the [lab](./lab.md).

**1. Count per owner.** `COUNT(*)` reports four tickets for owner 1, two for owner 2 and three for owner 3. `GROUP BY owner_id` produces a separate output row for each owner.

**2. Count each status.** Two `COUNT(*) FILTER` expressions work over the same owner group. Owner 1 has two open and one resolved ticket. Owner 2 has one of each. Owner 3 has zero tickets in both counts. Filtering the input to open and resolved tickets would make owner 3 disappear before grouping.

**3. Keep groups that meet a threshold.** `HAVING COUNT(*) >= 3` keeps owner 1's four-ticket group and owner 3's three-ticket group. Owner 2's two-ticket group falls below the threshold. `WHERE` cannot use `COUNT(*)` to filter pre-aggregation rows.

**4. Count tickets, not join copies.** Ticket 102 has two tag links, so the `LEFT JOIN` creates five rows for owner 1's four tickets: 101 (one), 102 (two), 103 (one unmatched left row), 104 (one). `COUNT(DISTINCT t.ticket_id)` counts four unique IDs. The [bad count](./unsafe-double-count.sql) mistakenly uses `COUNT(*)` for both values and reports 5 and 5.

**5. Ask whether an urgent tag exists.** The correlated subquery relates each outer ticket ID to its links. `EXISTS` needs one matching urgent tag, not a full list of tag rows. Filtering `t.owner_id = 1` keeps owner 2's private urgent ticket 105 out of the result. The output is 101 and 102.

**6. Compare with the right average.** For owner 1, priorities 1, 1, 2 and 2 average to 1.5. Tickets 103 and 104 exceed that average. The [wrong average](./unsafe-global-average.sql) omits the inner owner restriction; owner 2's priorities of 3 and 3 and owner 3's of 2, 2 and 2 raise the average across all nine tickets to 2.0, so no owner-1 ticket qualifies. A syntactically valid query can still answer the wrong question.
