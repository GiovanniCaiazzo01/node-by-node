# 31. Types, constraints and NULL

A support desk must reject impossible priorities, duplicate email addresses and tickets without a valid owner. It must also allow a ticket to have no resolution note yet. How can PostgreSQL protect these rules even when an application sends incorrect data?

[Chapter 30](../30-relational-models-and-schemas/README.md) introduced two tables and a foreign key. Here we add types, defaults and constraints, and learn why missing data needs special care.

## 31.1 Types describe values; constraints describe rules

An `integer` stores whole numbers, while `text` stores variable-length text. PostgreSQL also has `boolean`, `numeric`, `date` and timestamp types. Choose a type for what a value means. A phone number is `text` even if it contains only digits, because you never add two of them.

Types alone cannot express every rule. An `integer` can hold 99, even if our priority scale permits only 1–3. A `text` column accepts the same email twice.

A `NOT NULL` constraint requires a value. A `DEFAULT` fills an **omitted** value, but does not replace an explicitly supplied `NULL`.

```sql
priority integer NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3)
```

`CHECK` rejects a row only when its condition is false. `NULL BETWEEN 1 AND 3` is neither true nor false but **unknown**, so the check lets it through. That is why this column also needs `NOT NULL`.

## 31.2 Uniqueness and relationships

`UNIQUE` stops a second user from storing the same email address. For `text` it compares exact strings, so `alex@example.test` and `Alex@example.test` count as different. If your application treats them as the same, it must store one normalized form or use a unique index on `lower(email)`.

An optional `external_ref text UNIQUE` can identify a ticket imported from another system. By default, a unique constraint treats nulls as distinct from each other, so many tickets may have no external reference. `UNIQUE NULLS NOT DISTINCT` allows only one.

Our `owner_id integer NOT NULL REFERENCES users(user_id)` foreign key requires a matching owner.

## 31.3 Missing is different from empty

`NULL` means missing or unknown, not zero, `FALSE` or an empty string. SQL conditions can be true, false or unknown. With a missing note, `resolved_note = 'Invoice sent'` produces unknown, not false.

A `WHERE` clause keeps a row only when its condition is true. So `WHERE resolved_note = NULL` finds nothing. To find missing notes, write `WHERE resolved_note IS NULL`.

Consider these three possible note values:

| `resolved_note` | `= 'Invoice sent'` | `<> 'Invoice sent'` | `IS NULL` |
| --- | --- | --- | --- |
| `NULL` | unknown | unknown | true |
| `'Invoice sent'` | true | false | false |
| `'Other note'` | false | true | false |

The `<>` operator means "not equal", and it does not match a missing note either. To find every ticket whose note is not `Invoice sent`, including those with no note, use `resolved_note IS DISTINCT FROM 'Invoice sent'`. It treats `NULL` as an ordinary, comparable value.

## 31.4 Run the example

[example.sql](./example.sql) creates `desk_ch31_demo`, adds users and three tickets, and reads priorities and missing-note conditions. Ticket 101 uses default priority 2. Ticket 102 has a note and external reference. Two tickets omit both optional fields.

Before running it, predict which tickets the last two filters select: `<> 'Invoice sent'` and `IS DISTINCT FROM 'Invoice sent'`.

With the [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md) database running and `DESK_PG_PASSWORD` set, run this from the chapter directory:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

The `<>` filter selects no tickets. Ticket 102 has that exact note, and the missing notes on 101 and 103 make the comparison unknown. The `IS DISTINCT FROM` filter selects 101 and 103.

The example ends with `ROLLBACK`, which removes its schema and rows.

## 31.5 Practice the rules

The [lab](./lab.md) asks you to complete a copy of [starter.sql](./starter.sql) named `answer.sql`. Try it before reading the [explained solution](./solution.md) and [reference SQL](./solution.sql). The [verification script](./verify.sh) runs your answer and [SQL assertions](./assertions.sql) in one transaction, rolls back, and confirms that the lab schema is gone.

```sh
sh verify.sh answer.sql     # expected success after your changes
sh verify.sh starter.sql    # expected failure: incomplete
sh verify.sh solution.sql   # expected success
```

The assertions compare the sample rows. They also try a duplicate email, a nonexistent owner, an invalid priority, an explicit null priority and a reused external reference. PostgreSQL must reject each one.

**Recap:** a `DEFAULT` fills in omitted values but not an explicit `NULL`. A `CHECK` accepts unknown, so pair it with `NOT NULL` when the value is required. Use `IS NULL` and `IS DISTINCT FROM` wherever a value may be missing.

[Previous chapter](../30-relational-models-and-schemas/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../32-crud-and-returning/README.md)

## Further reading

- [Data types](https://www.postgresql.org/docs/18/datatype.html): the full list, with sizes and ranges.
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html): `CHECK`, `NOT NULL`, `UNIQUE` and foreign keys.
- [Default values](https://www.postgresql.org/docs/18/ddl-default.html).
- [Comparison functions and operators](https://www.postgresql.org/docs/18/functions-comparison.html): `IS NULL` and `IS DISTINCT FROM`.
- [Logical operators](https://www.postgresql.org/docs/18/functions-logical.html): the three-valued truth tables.

[Verification record](../../docs/verification/31-types-constraints-and-null.md)
