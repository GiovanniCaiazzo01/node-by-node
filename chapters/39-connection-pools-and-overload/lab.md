# Lab — Keep a six-ticket burst from becoming an unlimited queue

The Support Desk is about to accept more ticket reads than its database can process at once. The checker gives you **one shared `pg.Pool` with `max: 2`**. You must build an application-level dispatcher that accepts a small amount of pending work and refuses the rest before it reaches the pool.

Complete `answer.mjs`, a copy of [starter.mjs](./starter.mjs). Export `createDispatcher(pool)`, returning an object with:

- `read(ticketId)`: an asynchronous operation that returns the numeric ticket ID.
- `stats()`: the admission gate's `{ active, waiting }` snapshot.

Use the provided [admission module](./admission.mjs) with `maxActive: 3`, `maxWaiting: 1`. Place the **entire database operation inside** `admission.run()`, including client checkout. Acquire a client with `await pool.connect()`, execute `SELECT $1::integer AS ticket_id, pg_sleep(0.12)` using `[ticketId]` as a parameter, return the resulting ID, and release the client in `finally`.

Do not construct another pool. Do not catch and silence errors. The checker owns the pool lifecycle; you own the checked-out client until you release it.

## Expected behavior

The checker submits six tickets (IDs 101–106) without waiting between submissions. Right after submission, the gate should report **three active** and **one waiting**. Tickets **101–104** should eventually succeed. Tickets **105–106** must reject with `OverloadedError` without reaching PostgreSQL. After the burst, the gate should show zero active and zero waiting. The pool must not contain more than two clients.

From this chapter directory, create the answer file and check the admission mechanism without any database.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node --test admission.test.mjs
```

For a real integration test, start the disposable Chapter 29 PostgreSQL database, install dependencies with `npm ci`, set `DESK_PG_PASSWORD` as documented there, then run from this chapter directory:

```sh
# After editing answer.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs answer.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs starter.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs solution.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs unsafe-unbounded.mjs
```

The checker then shortens the statement deadline on its own database sessions and runs a valid ticket read. The query should reject with PostgreSQL code `57014`, and the dispatcher must still return its client and release its admission slot. A leaked client counts as a failure. The checker discards that client so it can finish reporting the error.

The [unbounded candidate](./unsafe-unbounded.mjs) lets too many callers wait because `pool.max` only limits connections. Expect exit 1 for an incorrect candidate. Exit 2 points to the invocation or disposable database setup. Compare your attempt with [solution.md](./solution.md) and [solution.mjs](./solution.mjs). Why does limiting connections leave the waiting line unbounded? What happens if a client is never returned?
