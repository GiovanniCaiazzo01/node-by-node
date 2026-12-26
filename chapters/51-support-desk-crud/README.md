# 51. Support-desk CRUD: a ticket belongs to someone

Alice opens a support ticket. Bob knows its ID and tries to change its title. A working API must let Alice create, view, edit and delete her ticket **without** letting Bob act on it.

**CRUD** means *create, read, update and delete*. We already practiced the operations in SQL and learned about sessions and ownership. Now we put those ideas together as one small ticket workflow. We run the rules without dependencies first, then connect the same service to Fastify and PostgreSQL.

## 51.1 What may the client choose?

Our ticket has an ID, an owner, a title, a description and a status. A new ticket starts as `open`. The client supplies **only** `title` and `description`. The server supplies the owner from an authenticated session and assigns the new ID and initial status.

These routes cover each person's own tickets. Even an administrator sees only their own here; the shared queue, search and status updates arrive in Chapter 52.

Titles are trimmed and must be 3–80 characters long; descriptions, 3–500. The code measures `string.length`, which counts UTF-16 code units, so most emoji count as two. Create and edit input accepts no other field: not a status, not an owner ID.

## 51.2 One operation, one owner check

Open [service.mjs](./service.mjs). Its functions return small result objects such as `{ kind: 'ok', ticket }`, `{ kind: 'not_found' }` and `{ kind: 'invalid' }`. They know nothing about HTTP. Each expects a **trusted principal**: an account ID and role that came from the verified session in Chapters 49–50.

The [memory repository](./memory.mjs) exposes five methods: `createOwned`, `listOwned`, `findOwned`, `editOwned` and `deleteOwned`. Both reads and writes apply the owner ID, instead of performing an unrestricted write after a separate permission check. A missing ticket and another person's ticket both produce `not_found`. The public response contains `id`, `title`, `description` and `status`, but not internal notes.

The design makes `PATCH` partial: `{ "description": "Now reproduced on desktop" }` changes just the description. An empty patch, `{ "status": "resolved" }` or `{ "ownerId": 2 }` is invalid. A delete succeeds once; another delete of the same ticket returns `not_found`.

## 51.3 Run the full journey

From this directory, using Node.js 22 or newer:

```sh
node example.mjs
node --test service.test.mjs
node check.mjs memory.mjs
node check.mjs unsafe-unscoped.mjs
```

The example prints:

```text
created open
1
not_found
Login error on mobile
deleted
not_found
```

The reference checker should print `PASS: owner-scoped CRUD and negative cases` and exit 0. The final command should exit 1, because [unsafe-unscoped.mjs](./unsafe-unscoped.mjs) reads a ticket without checking its owner. The checker imports candidate code into its own process, so run only files you trust.

## 51.4 What changes when data is persistent?

A `Map` does not survive a restart, and two server processes would each have their own. In the PostgreSQL adapter below, the database assigns the ID and the owner check happens in the SQL statement itself. A delete looks like this:

```sql
DELETE FROM tickets
WHERE id = $1 AND owner_id = $2
RETURNING id;
```

Here `$1` is the ticket ID and `$2` comes from the verified account, not the JSON body. If no row matches, `RETURNING` gives an empty result rather than an error. This is a hard delete: the row is gone. A service with audit or retention rules would mark the ticket as deleted instead.

## 51.5 Connect a verified session to SQL and HTTP

The [Fastify application](./app.mjs) registers five routes through [routes.mjs](./routes.mjs). No client-provided account ID or role is accepted. Each route first checks the bearer session in an `onRequest` hook using Chapter 49's `currentUser` function, then constructs Chapter 50's trusted principal from the database account. A missing, forged or expired session gets HTTP 401.

| Request | Result when permitted |
| --- | --- |
| `POST /tickets` | 201 with the new public ticket |
| `GET /tickets` | 200 with the current user's tickets |
| `GET /tickets/:id` | 200 with one public ticket |
| `PATCH /tickets/:id` | 200 with the updated public ticket |
| `DELETE /tickets/:id` | 204 with no response body |

Malformed fields and IDs get 400. Missing or another owner's ticket gets the same 404. The HTTP ID must fit the positive 32-bit integer range used by this SQL schema. The service enforces the same limit, because other code can call it without going through a route.

The [PostgreSQL repository](./sql.mjs) offers the same five methods as the memory repository. Every ticket SELECT, UPDATE and DELETE carries the owner condition in its own statement. PostgreSQL generates IDs and the default `open` status. A partial edit uses `COALESCE`, so an omitted field keeps its stored value. Lists are ordered by ID and stop at 100 rows. A user with more tickets cannot see the rest through this route; Chapter 52 adds pagination to the admin queue.

The queries never select the `internal_note` column, and Fastify limits request bodies to 16 KiB.

With the disposable Chapter 29 PostgreSQL 18 instance running at `127.0.0.1:55432`:

```sh
npm ci
npm run test:offline
npm run test:auth     # anonymous requests are refused before parsing
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm run test:unsafe
```

[check-http.mjs](./check-http.mjs) sends requests through `app.inject()` with real stored sessions. It covers the five routes, denied cross-owner access with unchanged data, forbidden fields and expired sessions. The broken candidate, [unsafe-unscoped-sql.mjs](./unsafe-unscoped-sql.mjs), drops the owner filter from reads and must fail on a cross-owner read.

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It removes only the `desk_ch51_lab` schema it created.

## 51.6 Practice and recap

Complete the independent [lab](./lab.md) using the [starter](./starter.mjs). Then compare the [explained solution](./solution.md). Ask yourself: which fields may the client set, who supplies the owner, and where must the owner check happen on delete?

**Recap:** create supplies server-owned fields, list/read/edit/delete enforce ownership, patch changes only permitted fields, and a negative test checks that a forbidden operation did not alter another person's data.

[Previous chapter](../50-authorization-and-resource-ownership/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../52-administrative-workflows/README.md)

## Further reading

- [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html): checking permission on every request.
- [PostgreSQL 18 RETURNING](https://www.postgresql.org/docs/18/dml-returning.html): reading back inserted, updated and deleted rows.
- [node-postgres queries](https://node-postgres.com/features/queries): parameterized statements.
- [Fastify Routes](https://fastify.dev/docs/latest/Reference/Routes/): route options, including `bodyLimit`.

[Verification record](../../docs/verification/51-support-desk-crud.md)
