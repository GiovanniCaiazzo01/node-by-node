# 30. Relational models and schemas

A support desk needs to remember who opened each ticket. We could copy an email address into every ticket. But what happens when someone changes that address? We would have to update every copy, and one missed update would leave conflicting information.

A **relational model** separates different kinds of records into tables, then connects related rows by identifiers. This chapter starts with two small tables: users and tickets.

## 30.1 One table for each kind of record

Here is a tempting first model:

| Ticket | Owner email | Title |
| --- | --- | --- |
| 101 | alex@example.test | Cannot sign in |
| 102 | alex@example.test | Invoice missing |
| 103 | blair@example.test | Change email |

Alex's email appears twice. We can avoid that repetition by storing users and tickets separately.

**Users**

| user_id | email |
| --- | --- |
| 1 | alex@example.test |
| 2 | blair@example.test |

**Tickets**

| ticket_id | owner_id | title |
| --- | --- | --- |
| 101 | 1 | Cannot sign in |
| 102 | 1 | Invoice missing |
| 103 | 2 | Change email |

A **table** describes a kind of record. Each **row** is one record; each **column** has a name and meaning. The tickets now store an `owner_id` instead of repeating the owner's email. One user can own many tickets, which makes this a **one-to-many relationship**.

## 30.2 Primary and foreign keys

A **primary key** identifies each row. Here, `user_id` identifies a user and `ticket_id` identifies a ticket. PostgreSQL primary keys must be unique and cannot be NULL.

A **foreign key** connects a value in one table to a permitted value in another. `tickets.owner_id` refers to `users.user_id`. PostgreSQL can reject a new ticket that points to a nonexistent user.

```mermaid
erDiagram
  users ||--o{ tickets : owns
  users {
    integer user_id PK
    text email
  }
  tickets {
    integer ticket_id PK
    integer owner_id FK
    text title
  }
```

The line reads: one user owns zero or more tickets, and each ticket has exactly one owner. We write small integer IDs by hand here. Real tables usually let the database generate them.

## 30.3 A database contains schemas

We connect to the PostgreSQL database named `support_desk`. Inside a database, a **schema** is a namespace that groups objects such as tables. We use `desk_ch30_demo` for this example.

The qualified name `desk_ch30_demo.tickets` tells PostgreSQL exactly which schema contains the table. With the bare name `tickets`, PostgreSQL would look through the schemas on the connection's **search path** instead, usually ending at the default schema, `public`. Chapter 29's marker table is in `public`.

## 30.4 Run the relational model

Read [example.sql](./example.sql) before running it. The file creates a schema and two tables with their keys, adds two users and three tickets, and reads the tickets in ID order.

The file starts with `BEGIN` and ends with `ROLLBACK`. Everything between them is one **transaction**, and `ROLLBACK` undoes all of it, so you can run the file as often as you like.

Start the PostgreSQL environment from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md) and keep `DESK_PG_PASSWORD` set. If you gave that Compose project a [custom name](https://docs.docker.com/compose/how-tos/project-name/), export it as `DESK_PG_PROJECT_NAME`; the examples and checkers in the SQL chapters read it. Otherwise leave it unset.

From this chapter's directory:

```sh
docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f - < example.sql
```

Here, `psql -f -` reads SQL from standard input. The final query prints:

```text
 ticket_id | owner_id |      title
-----------+----------+-----------------
       101 |        1 | Cannot sign in
       102 |        1 | Invoice missing
       103 |        2 | Change email
(3 rows)
```

The query uses `ORDER BY ticket_id` because SQL does not guarantee any row order without it.

## 30.5 What the model does not guarantee

Changing Alex's email is now one update in one row. But nothing yet stops two users from having the same email address. Chapter 31 adds that rule.

The foreign key guarantees that a ticket's owner exists. It does not decide who may read the ticket. That is the application's job, and later chapters build it.

**Recap:** a database contains schemas, and schemas contain tables. A primary key identifies a row, and a foreign key makes PostgreSQL check that the row it points to exists.

## 30.6 Practice with a separate lab

Work through the [lab](./lab.md) and complete a copy of [starter.sql](./starter.sql) named `answer.sql`. Then compare it with the [explained solution](./solution.md) and [reference SQL](./solution.sql).

Two incorrect answers are included for comparison. Both contain exactly the right rows:

- [unsafe-no-foreign-key.sql](./unsafe-no-foreign-key.sql) omits the owner foreign key.
- [unsafe-wrong-types.sql](./unsafe-wrong-types.sql) uses `bigint` and `varchar(200)` where the lab asks for `integer` and `text`.

They show why the checker looks further than the data. The [checker](./check.mjs) runs your answer and a set of [SQL assertions](./assertions.sql) in one transaction. It compares the rows, the column types and the keys. Then it tries to insert a ticket with an unknown owner and one with a duplicate ID, and PostgreSQL must reject both. At the end it rolls back and confirms that the lab schema is gone.

```sh
node check.mjs ./answer.sql                  # expected success after your changes
node check.mjs ./starter.sql                 # expected failure: no tables
node check.mjs ./unsafe-no-foreign-key.sql   # expected failure: missing owner foreign key
node check.mjs ./unsafe-wrong-types.sql      # expected failure: wrong column types
node check.mjs ./solution.sql                # expected success
```

Exit code `1` means that PostgreSQL ran your answer and something was wrong with it. Exit code `2` means that the check could not run: a bad file name, a stopped database, or a leftover `desk_ch30_lab` schema.

The checker refuses answers that contain transaction or `psql` backslash commands, because those would break its own transaction. That catches accidents, not malicious SQL, so run only files you trust.

You can test the checker itself without PostgreSQL. This uses a fake `docker` command and does not check any SQL:

```sh
node --test check.test.mjs
```

[Previous chapter](../29-postgresql-in-a-disposable-local-environment/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../31-types-constraints-and-null/README.md)

## Further reading

- [Table basics](https://www.postgresql.org/docs/18/ddl-basics.html): creating and dropping tables.
- [Schemas](https://www.postgresql.org/docs/18/ddl-schemas.html): qualified names and the search path.
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html): primary and foreign keys.
- [psql](https://www.postgresql.org/docs/18/app-psql.html): `-f` and exit codes.

[Verification record](../../docs/verification/30-relational-models-and-schemas.md)
