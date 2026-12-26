# Solution — Separate types from business rules

After attempting the [lab](./lab.md), compare your design with [solution.sql](./solution.sql).

The `integer` ID and priority types describe whole-number values. A primary key identifies each row; the foreign key points each ticket to a known user. A unique, nonnull email prevents duplicated known addresses, but does not prove that an address is verified.

The priority uses `DEFAULT 2`, `CHECK (priority BETWEEN 1 AND 3)` and `NOT NULL` for different reasons. Omitting a priority supplies 2. A value of 4 is rejected by the check. An explicit null is rejected by `NOT NULL`; a check by itself accepts unknown.

`external_ref` is optional and unique for known references. PostgreSQL's default uniqueness semantics allow the null values on tickets 101 and 103. `resolved_note` is likewise optional. Use `IS NULL` to locate missing notes, rather than comparing them to `NULL` with `=`. Likewise, `resolved_note <> 'Invoice sent'` does not include missing notes: `NULL` comparisons yield unknown, which a `WHERE` clause does not select. For the lab's three tickets, `resolved_note IS DISTINCT FROM 'Invoice sent'` selects 101 and 103 but not 102, because it treats missing notes as distinct from the known string.

The [assertions](./assertions.sql) check the rows, defaults and null behavior and trigger five expected constraint failures within PL/pgSQL exception blocks.
