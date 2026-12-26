# 39. Connection pools and overload

A support desk receives ten ticket requests at once. The database can serve only a few queries at a time. Should the Node.js service open ten new connections, put every request in a waiting line, or refuse some of the work?

A **connection pool** reuses a limited number of database connections. It avoids making a new connection for every query. But the pool's maximum size does not limit how many requests may wait for one of those connections. We need to bound both the connections and the waiting work.

## 39.1 One connection is not one request

Each PostgreSQL client represents a connection to the database server. A Node.js process can have many requests in progress without needing one connection for each. A request holds a connection only while a query or transaction needs it.

The `pg` package supplies a `Pool`:

```js
import pg from 'pg';
const pool = new pg.Pool({
  max: 2,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 1000,
});
```

`max: 2` limits this one pool to two clients (the default is 10). If both are checked out, another `pool.connect()` request waits for a release. By default `pg` waits forever, so one client that is never returned can hang every later request. `connectionTimeoutMillis` bounds that wait. It does not stop a slow SQL statement; for that, the demo also sets PostgreSQL's `statement_timeout`.

For one independent query, prefer `pool.query(sql, values)`: it acquires and releases a client for you. For a multi-statement transaction, acquire **one** client and keep all its statements on that same connection, as in [Chapter 38](../38-transactions-isolation-and-locking/README.md).

## 39.2 Checked-out clients must come back

When you explicitly call `pool.connect()`, always release the acquired client:

```js
const client = await pool.connect();
try {
  const result = await client.query(
    'SELECT $1::integer AS ticket_id', [101],
  );
  console.log(result.rows[0].ticket_id);
} finally {
  client.release();
}
```

The `finally` block runs after success or a thrown query error. If code forgets `release()`, the pool may run out of available clients even though PostgreSQL is healthy. `connect()` sits outside the `try` because a failed checkout leaves nothing to release. Finish or roll back a transaction before releasing its client: the pool does not reset the connection, so the next request would inherit the open transaction.

Create one pool per process and share it; a pool per request would defeat the purpose. `pool.end()` closes it when a script finishes or the service shuts down. Always register an `error` listener on the pool. If PostgreSQL restarts while a client is idle, the pool emits `error`, and an unhandled `error` event terminates the Node.js process. That listener covers idle clients only. While your code holds a client from `pool.connect()`, listen for `error` on the client too, as [example.mjs](./example.mjs) does.

## 39.3 The pool's waiting line can grow

The pool reports `totalCount`, `idleCount` and `waitingCount`. With `max: 2`, a burst of one thousand queries leaves 998 callers in `waitingCount`. PostgreSQL sees only two connections, but the Node.js process holds memory for every waiting request, and the last caller waits for all the others.

**Admission control** decides how much work the application will accept *before* it reaches the pool. Our small [admission module](./admission.mjs) allows four active operations, two additional waiters, then rejects the next submission with `OverloadedError`.

```mermaid
flowchart LR
  R["8 requests"] --> G{"Admission gate"}
  G -->|"4 active"| P["Pool, max 2"]
  G -->|"2 waiting"| Q["Bounded queue"]
  Q -->|"slot freed"| P
  G -->|"2 rejected"| X["OverloadedError"]
  P --> DB[("PostgreSQL")]
```

A prompt rejection is often kinder than a long queue: the caller can retry or show a message instead of timing out. An HTTP API would usually translate it into `503 Service Unavailable`.

The module hands a freed slot to the oldest waiting task and releases slots in `finally`. It cannot cancel a queued request, expire one that has waited too long, or drain during shutdown. A real service needs all three.

## 39.4 Observe a short burst

[example.mjs](./example.mjs) submits **eight** read-only PostgreSQL queries at once. Each uses `pg_sleep(0.15)` to make contention visible. A pool of two connections serves at most two queries at a time, while admission permits four active tasks and two waiters. The final two submissions are rejected before acquiring a client.

Expect `offered: 8`, `complete: 6`, `rejected: 2` and `failed: 0`. The initial pool counts can vary with connection timing.

From this chapter directory, use Node.js 22+ and the **disposable** PostgreSQL 18 environment from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md). The Compose file exposes PostgreSQL only on local port `55432`. Set `DESK_PG_PASSWORD` according to Chapter 29, then:

```sh
npm ci
node --test admission.test.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node example.mjs
```

If the example prints `SETUP` and exits 2, check the npm install and the Chapter 29 server and connection settings, then retry. A failed burst or pool shutdown exits 1.

PostgreSQL has two seconds to execute each statement. The Node.js client waits at most four seconds for each query (`query_timeout`), so the example also exits if the connection stops delivering replies. After such a timeout the query may still be running on that connection, so the example calls `client.release(true)`, which closes the client instead of returning it to the pool.

## 39.5 A pool is not a scaling shortcut

A larger `max` may reduce waiting *in this pool* while adding more PostgreSQL sessions. That can increase database memory, lock contention and other costs. PostgreSQL has a server-side `max_connections` setting and reserves some slots for administrative access. If four application processes each have `max: 10`, together they can open 40 connections, before counting other services and admin tools.

Start from an explicit budget. Measure arrival rate, query durations, checkout waits, rejection rate, errors and PostgreSQL activity under the *same workload*. Decide whether a slow query, leaked client, excessive requests or too-small pool is the real bottleneck before increasing a limit. Do not keep a client checked out while you call another service; that turns the other service's latency into database pool exhaustion.

## 39.6 Practice: admit, run and release

The [lab](./lab.md) gives you a real pool with two clients. Write a dispatcher that admits only three active requests plus one waiter, runs a parameterized SQL read and always returns the client. Use a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Compare your answer with the [explained solution](./solution.md) and [reference implementation](./solution.mjs).

```sh
node --test admission.test.mjs         # no database or npm dependency
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs solution.mjs
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local \
  PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD" node check.mjs unsafe-unbounded.mjs
```

The checker starts with a live `SELECT 1` probe. If setup fails, it exits 2 before grading the candidate. It expects four returned IDs and two overload rejections. A second check triggers a real PostgreSQL statement timeout and verifies that the dispatcher propagates the error and releases its client. The unbounded candidate should exit 1.

**Recap:** a pool bounds database connections; admission control bounds accepted work. When requests queue up, look for a slow query or a leaked client before you raise `max`.

[Previous chapter](../38-transactions-isolation-and-locking/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../40-schema-migrations-and-recovery/README.md)

## Further reading

- [Pool API](https://node-postgres.com/apis/pool): every option, counter and event, including `release()`.
- [Pool sizing](https://node-postgres.com/guides/pool-sizing): how to divide a connection budget between processes.
- [Client API](https://node-postgres.com/apis/client): `statement_timeout` and `query_timeout`.
- [PostgreSQL connection settings](https://www.postgresql.org/docs/18/runtime-config-connection.html): `max_connections` and reserved slots.

[Verification record](../../docs/verification/39-connection-pools-and-overload.md)
