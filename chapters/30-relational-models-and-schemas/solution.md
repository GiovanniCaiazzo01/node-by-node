# Solution — Two tables, one ownership relationship

Read [solution.sql](./solution.sql) after attempting the [lab](./lab.md).

The `users` table stores each email once. The `user_id` primary key identifies the owner without depending on the address itself.

The `tickets` table stores each request once. Its `ticket_id` primary key identifies the ticket, while the `owner_id` foreign key points to `desk_ch30_lab.users(user_id)`. Alex owns tickets 101 and 102; Blair owns ticket 103. That is a one-to-many relationship.

The `NOT NULL` declarations require an email, an owner and a title. The primary keys prevent duplicate IDs, and the foreign key rejects a ticket for an owner that does not exist. The [version without a foreign key](./unsafe-no-foreign-key.sql) accepts the same rows, so successful inserts do not show that the relationship is enforced. You have to try a bad row.

The same is true of types. The values fit in `bigint` and `varchar(200)` too, as in [the wrong-types version](./unsafe-wrong-types.sql), so the checker reads the declared types from PostgreSQL's system catalog. Those types are not wrong in general; they are just not what this lab specified. `bigint` is a common choice for generated IDs in tables that may grow large.

We use explicit schema-qualified table names so the SQL does not depend on the connection's search path. The answer does not create the schema or contain transaction commands, because the [checker](./check.mjs) does both. Its [SQL assertions](./assertions.sql) are worth reading once you know some PL/pgSQL.

The model still accepts two users with the same email. Chapter 31 fixes that.

