# Lab — What values should a ticket accept?

Complete `answer.sql`, a copy of [starter.sql](./starter.sql), with two tables in the `desk_ch31_lab` schema. The verifier creates the schema and controls the transaction; do not add `BEGIN`, `COMMIT`, `ROLLBACK` or `CREATE SCHEMA` to your answer.

The `users` table requires `user_id integer PRIMARY KEY` and `email text NOT NULL UNIQUE`. The `tickets` table requires `ticket_id integer PRIMARY KEY`, `owner_id integer NOT NULL` referencing `users(user_id)`, `title text NOT NULL`, `priority integer NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3)`, optional `external_ref text UNIQUE` and optional `resolved_note text`.

Insert users `(1, 'alex@example.test')` and `(2, 'blair@example.test')`. Insert three tickets: 101 belongs to user 1, titled `Cannot sign in`, with no explicit priority, reference or note; 102 belongs to user 1, titled `Invoice missing`, priority 1, external reference `EXT-102` and note `Invoice sent`; 103 belongs to user 2, titled `Change email`, priority 3, and no reference or note. Use explicit column names.

A correct answer stores priority 2 for ticket 101, permits two absent external references, and rejects a duplicate email, orphan owner, priority 4, explicit null priority and duplicate nonnull external reference. Explain why `WHERE resolved_note <> 'Invoice sent'` would exclude tickets 101 and 103, and how `IS DISTINCT FROM` would include them without selecting ticket 102.

With the disposable Chapter 29 database running, use these commands from this chapter directory.

```sh
test -e answer.sql || cp starter.sql answer.sql
sh verify.sh answer.sql     # expected success after your changes
sh verify.sh starter.sql    # expected failure
sh verify.sh solution.sql   # expected success
```

Run only SQL you trust. Try the lab before reading [solution.md](./solution.md) or [solution.sql](./solution.sql).

The checker reports a setup problem with exit 2, such as a stopped database, and a failed answer with exit 1. Set `VERIFY_SQL_DEBUG=1` to see SQL errors or compare the actual and expected rows.
