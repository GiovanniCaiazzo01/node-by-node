# 47. PostgreSQL integration in Fastify

Our support-desk route works with a `Map`. What changes when tickets live in PostgreSQL? The HTTP handler should still be small. But a database call can fail, other requests can update the same row, and two related writes must either succeed together or leave no partial result.

In this chapter, we keep the three responsibilities from [Chapter 46](../46-layers-without-unnecessary-abstraction/README.md): Fastify handles HTTP; the repository runs SQL; PostgreSQL protects a conditional status change and its audit record. The exercise uses a **disposable training database** and a fixed, trusted owner ID. The next lessons cover [registration](../48-registration-and-password-security/README.md), [login](../49-login-sessions-and-tokens/README.md), and [resource authorization](../50-authorization-and-resource-ownership/README.md).

## 47.1 A pool belongs to the application, not the request

The `pg` package connects Node.js to PostgreSQL. A `Pool` reuses a bounded number of connections. Create a pool once for this Fastify instance and close it when Fastify shuts down. Do not create one pool for every incoming HTTP request.

```js
const pool = new pg.Pool({
  max: 2,
  connectionTimeoutMillis: 2500,
  statement_timeout: 3000,
});
pool.on('error', (error) => console.error('Idle client failed:', error.message));
const app = buildApp({ pool, ownerId: 1 });
// buildApp registers an onClose hook that calls pool.end().
```

`max` counts connections in this pool, not in the whole PostgreSQL server. `connectionTimeoutMillis` limits the wait for a connection. The server-side `statement_timeout` limits each statement. The `error` listener matters: if PostgreSQL restarts while a connection sits idle, the pool emits `error`, and an unhandled `error` event ends the process. Review [Chapter 39](../39-connection-pools-and-overload/README.md) for waiting queues and admission control. Fastify's `onClose` runs when `app.close()` is invoked, after in-flight HTTP requests finish.

## 47.2 Data values are parameters, not pieces of SQL

Open [db.mjs](./db.mjs). `getForOwner()` sends a query with `$1` and `$2` placeholders:

```js
const result = await pool.query(
  'SELECT id, title, status FROM desk_ch47_lab.tickets WHERE id = $1 AND owner_id = $2',
  [id, ownerId],
);
```

Node-postgres sends parameter values separately from the SQL text, so a value can never change the query's structure. Never build the predicate with a string such as `` `... WHERE id = ${id}` ``. Placeholders work only for values; table and column names must come from fixed text in your code.

The `ownerId` here comes from application setup, never from the request. That lets us practice owner scoping in SQL before we have logins. Chapter 50 replaces the fixed owner with an identity taken from a verified session.

The `id` column is a PostgreSQL `integer`, so its largest value is 2,147,483,647. A larger number in the URL would make the query fail and surface as a 500, so [app.mjs](./app.mjs) rejects it with 400 first.

## 47.3 A status change and its event are one transaction

A ticket can move from `open` to `in_progress`, then to `resolved`. This is the policy from Chapter 46. We now write both the ticket's new status and a `ticket_events` row.

A **transaction** groups statements into an all-or-nothing database operation. In [db.mjs](./db.mjs) the sequence is:

1. Acquire **one** client and run `BEGIN`.
2. Run `UPDATE ... WHERE id = $1 AND owner_id = $2 AND status = $3 RETURNING ...`.
3. If exactly one row changed, insert the event and run `COMMIT`. Otherwise, distinguish a missing scoped ticket from a conflicting status and run `ROLLBACK`.
4. On a SQL error, attempt `ROLLBACK`; in all cases, release the client in `finally` (discarding it if rollback failed).

```mermaid
flowchart TD
    A["BEGIN"] --> B["UPDATE ticket WHERE id, owner and old status match"]
    B -->|"0 rows"| C["ROLLBACK: 404 or 409"]
    B -->|"1 row"| D["INSERT event"]
    D -->|"ok"| E["COMMIT: 200"]
    D -->|"error"| F["ROLLBACK: 500, ticket unchanged"]
```

The expected old status in `WHERE` settles races. If two requests both expect `open`, the second `UPDATE` waits for the first transaction to finish. Under PostgreSQL's default `READ COMMITTED` isolation it then rechecks the row, sees `in_progress`, and matches nothing. `RETURNING` hands back the new public values without another read.

`pool.query()` is convenient for one independent statement. Do not use it for a transaction: each call may use a different connection, and a transaction belongs to one connection.

A checked-out client also needs its own `error` listener, because the pool listens only on idle clients. Without it, a connection lost between `BEGIN` and `COMMIT` would crash the process instead of failing one request. `changeStatus()` adds the listener after checkout and discards the broken client on release.

## 47.4 Make a database failure visible, then check recovery

The [fixture](./schema.sql) seeds three tickets: 101 and 102 belong to owner 1; 103 belongs to owner 2. The [checker](./check.mjs) first verifies that owner 1 cannot read or change ticket 103. It then changes tickets 101 and 102, checking that audit rows are created only for successful transitions.

The checker also adds a temporary constraint that rejects a `resolved` event. It asks the API to resolve ticket 102. PostgreSQL must reject the **event insert**; the whole transaction must roll back, including the preceding ticket UPDATE. The checker reads ticket 102 again and expects `in_progress`, not `resolved`.

The API answers 500 for that request, which is correct: the change did not happen. The [unsafe candidate](./unsafe-unscoped.mjs) omits `owner_id` from its SQL and must fail a cross-owner check.

## 47.5 Run the example and lab

Use Node.js 22+, a working npm registry, and the **local disposable PostgreSQL 18** from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md), listening on `127.0.0.1:55432`. Never point these scripts at production: the checker creates and later drops a dedicated schema. Set the Chapter 29 password in your shell without committing it:

```sh
cd chapters/47-postgresql-integration-in-fastify
npm ci
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
node --test db.test.mjs
npm test
npm test # Repeat to verify the checker removed its fixture.
npm run test:starter
npm run test:unsafe
```

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It also verifies that the app closes its own pool.

The checker refuses other connection settings and removes only the `desk_ch47_lab` schema it created. If a run is interrupted, inspect that schema before dropping it yourself. The offline tests in `db.test.mjs` use a stub, so they check which statements are sent, not how PostgreSQL behaves.

### Run the standalone example

Stay in this chapter directory with the PostgreSQL settings from above. Run this block while the checker is idle. It reads the SQL files from this directory and runs `psql` inside the Chapter 29 database container. You only need Docker Compose and Node.js on the host.

If you started the disposable database with a custom name, keep the same `DESK_PG_PROJECT_NAME` used in the [SQL examples](../30-relational-models-and-schemas/README.md#304-run-the-relational-model). If you already use `COMPOSE_PROJECT_NAME` for this database, that also works when `DESK_PG_PROJECT_NAME` is unset. For the default Chapter 29 project, leave both unset.

```sh
(
  set -e
  if [ -n "${DESK_PG_PROJECT_NAME:-}" ]; then
    export COMPOSE_PROJECT_NAME="$DESK_PG_PROJECT_NAME"
  fi

  pg47() {
    docker compose -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml \
      exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk "$@"
  }

  pg47 --single-transaction -f - < schema.sql
  trap 'pg47 -f - < cleanup.sql || exit 1' EXIT
  npm run example
)
```

Look for `read: 200` with ticket 101 in `open`, `changed: 200` with the same ticket in `in_progress`, and `other owner: 404`.

If the Node.js command reports `SETUP` and exits 2, check the npm install, PostgreSQL settings and fixture setup, then repeat the block. An unexpected HTTP status or a shutdown error exits 1. The example prints the responses after the app closes its pool.

The setup runs in one transaction. If the schema already exists, setup stops before registering cleanup. Once setup succeeds, the exit trap runs [cleanup.sql](./cleanup.sql) when the block finishes, including when the Node.js command fails. Each run starts with fresh tickets. The checker manages its own fixture.

### Try the lab

Try the [independent lab](./lab.md) with a copy of [starter.mjs](./starter.mjs) named `answer.mjs` before opening [solution.md](./solution.md) and [solution.mjs](./solution.mjs). The test of your answer is `node check.mjs ./answer.mjs`; the unfinished starter returns 501 and must not pass.

**Recap:** reuse one bounded pool, pass SQL values as parameters, scope reads and writes to a trusted identity, keep related writes on one client inside a transaction, and verify a rollback by reading the database.

[Previous chapter](../46-layers-without-unnecessary-abstraction/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../48-registration-and-password-security/README.md)

## Further reading

- [node-postgres queries](https://node-postgres.com/features/queries): parameters and result objects.
- [node-postgres Pool API](https://node-postgres.com/apis/pool): sizing, `release()`, `end()` and the `error` event.
- [node-postgres transactions](https://node-postgres.com/features/transactions): why one client owns a transaction.
- [PostgreSQL 18 Read Committed isolation](https://www.postgresql.org/docs/18/transaction-iso.html#XACT-READ-COMMITTED): how a waiting `UPDATE` rechecks its row.
- [PostgreSQL 18 UPDATE](https://www.postgresql.org/docs/18/sql-update.html): `RETURNING` and row counts.

[Verification record](../../docs/verification/47-postgresql-integration-in-fastify.md)
