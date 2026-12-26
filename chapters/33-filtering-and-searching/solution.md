# Solution — Group the owner boundary first

Read [solution.sql](./solution.sql) after trying the [lab](./lab.md).

**Task 1 — active tickets.** The first `WHERE` requires `owner_id = 1` and a parenthesized choice between `open` and `in_progress`. Without parentheses, an in-progress ticket from user 2 also matches, because `AND` binds more tightly than `OR`. See the deliberately [incorrect grouped-filter example](./unsafe-or.sql): it includes ticket 108 and therefore fails the check.

**Task 2 — invoice titles.** `ILIKE '%invoice%'` matches the keyword anywhere in the title, ignoring case. Ticket 102 has lowercase `invoice`, 104 has uppercase `INVOICE`, and 107 and 109 use mixed case. A plain `LIKE` finds only ticket 102, as the [incorrect version](./unsafe-like.sql) shows.

**Task 3 — time bounds.** We select `created_at >= TIMESTAMP '2026-10-04 00:00:00'` and `created_at < TIMESTAMP '2026-10-06 00:00:00'`. This includes every representable timestamp on October 5 and excludes the midnight boundary on October 6, where ticket 107 sits. It is clearer than guessing `23:59:59.999999`.

**Task 4 — missing note.** `status = 'resolved' AND resolved_note IS NULL` selects ticket 109. `resolved_note = NULL` would be unknown, so it would not select that row.

**Task 5 — a literal percent sign.** `title LIKE '%#%%' ESCAPE '#'` has three percent signs with two different roles. The first and last are wildcards; the middle `#%` matches an actual percent character. Only ticket 106 contains one. Likewise `#_` could match a literal underscore.

Every query orders by `ticket_id`. That makes the output stable and easy to compare. In an API, the owner ID would come from the authenticated user and the search text from a bound parameter.
