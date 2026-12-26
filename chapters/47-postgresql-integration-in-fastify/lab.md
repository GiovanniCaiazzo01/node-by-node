# Lab — Connect a Fastify route to PostgreSQL safely

## Your task

Build `GET /tickets/:id` and `PATCH /tickets/:id/status` in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Use the SQL repository pattern in [db.mjs](./db.mjs) rather than implementing database rules in the route. Work only with the [disposable fixture](./schema.sql). Assume `ownerId: 1` was supplied by a trusted caller for this exercise; clients may **not** choose their owner by URL, body or query string.

The ticket workflow is `open → in_progress → resolved`. A successful update must write one audit event in the **same transaction**. Your app must close its pool through Fastify's `onClose` hook. Avoid duplicating the transition rule in both the handler and database adapter.

## Passing behavior

- `GET /tickets/101` returns HTTP 200 and only `id`, `title`, `status`. `GET /tickets/103` returns 404 because ticket 103 is a different owner's record.
- `PATCH /tickets/103/status` returns 404 and changes no rows. `PATCH /tickets/101/status` with `resolved` returns 409 when it is still `open`.
- An `in_progress` request for ticket 101 succeeds once; the same request again returns 409. A valid change adds exactly one event record.
- Bad path IDs (including numbers beyond the PostgreSQL `integer` maximum, 2,147,483,647), unsupported statuses and missing status must return 400, not a SQL syntax error.
- A forced database constraint error during event insertion returns an unsuccessful HTTP response and leaves the earlier ticket update rolled back. Do not turn it into HTTP 200 or silently swallow it.

## Run the checks

From this chapter directory, create the answer file before editing.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
```

Install `fastify@5.12.8` and `pg@8.23.1` with `npm ci`; start only the disposable Chapter 29 PostgreSQL 18 database. Use the environment commands in [README.md](./README.md). Run the offline tests, then `node check.mjs ./answer.mjs` twice after completing your implementation. Run `npm test` to compare with the reference and `npm run test:unsafe` to see an ownership failure.

**Limits:** no ORM and no dynamic table names. In your own words, explain why `pool.query('BEGIN')` followed by `pool.query('UPDATE ...')` is wrong for a transaction, and why filtering the owner in `GET` but not in `UPDATE` would expose or modify another user's ticket.
