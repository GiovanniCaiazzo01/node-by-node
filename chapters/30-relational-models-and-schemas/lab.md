# Lab — Model users and tickets

A support desk has two users and three tickets. Build two tables so that a ticket points to its owner by ID instead of repeating an email address.

## Your task

Complete `answer.sql`, a copy of [starter.sql](./starter.sql), using the `desk_ch30_lab` schema name (the checker creates that schema in a transaction). Your file must create two tables:

- `users` with `user_id` (integer primary key) and `email` (required text).
- `tickets` with `ticket_id` (integer primary key), `owner_id` (required integer foreign key to `users.user_id`) and `title` (required text).

Insert the following sample records using explicit column names in each `INSERT`:

| Table | Records |
| --- | --- |
| users | `(1, 'alex@example.test')` and `(2, 'blair@example.test')` |
| tickets | `(101, 1, 'Cannot sign in')`, `(102, 1, 'Invoice missing')` and `(103, 2, 'Change email')` |

## How to reason about your result

Ask: Which table contains information about a person? Which table contains information about a support request? What value connects them? Does your database reject a ticket for an owner who does not exist?

A correct model should hold two users and three tickets. Alex has two tickets; Blair has one. A new ticket with `owner_id = 999` must fail with a foreign-key violation. A duplicate `ticket_id` must also fail. The column types must match the task exactly: `integer` IDs and `text` strings.

Do not put `BEGIN`, `COMMIT`, `ROLLBACK`, `DROP` or `psql` backslash commands into your answer. The [checker](./check.mjs) runs your file inside its own transaction and rolls it back.

The chapter's [example](./example.sql) uses the same pattern in another schema. Try the lab before opening [solution.md](./solution.md) and [solution.sql](./solution.sql).

## Run the checks

With the disposable PostgreSQL environment from Chapter 29 running, use these commands from this chapter directory:

```sh
test -e answer.sql || cp starter.sql answer.sql
# Edit answer.sql, then run the checks.
node check.mjs ./answer.sql                  # expected success after your changes
node check.mjs ./starter.sql                 # expected failure: unfinished
node check.mjs ./unsafe-no-foreign-key.sql   # expected failure: missing relationship
node check.mjs ./unsafe-wrong-types.sql      # expected failure: wrong column types
node check.mjs ./solution.sql                # expected success
node check.mjs ./solution.sql                # expected success again
```

Exit `1` means the SQL or a lab assertion failed. Exit `2` means the check could not run: look at the file name, Docker, the database, or a schema left by an earlier run. Run only SQL you trust.
