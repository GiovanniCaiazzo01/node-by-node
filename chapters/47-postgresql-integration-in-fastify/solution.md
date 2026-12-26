# Explained solution — PostgreSQL integration

Compare this reasoning with your own version before looking at [solution.mjs](./solution.mjs). The reference is assembled from [app.mjs](./app.mjs) and [db.mjs](./db.mjs) so the route and SQL remain readable independently.

The Fastify factory receives a pool and a trusted `ownerId` from its caller. It does not read `ownerId` from an HTTP request. Chapters 48–50 replace that fixed owner with a verified session. We validate the route parameter and status before calling the repository; response serialization publishes only the three public ticket fields.

For a read, `getForOwner(id, ownerId)` uses `WHERE id = $1 AND owner_id = $2`. Passing values separately avoids building SQL from request text. For a status change, the adapter checks out **one client** and starts a transaction. The `UPDATE` requires the exact expected status and owner, and returns the newly stored row. An audit `INSERT` follows on the **same client**. Only then does `COMMIT` happen. If the event insert fails, `ROLLBACK` removes the uncommitted ticket update as well.

When the conditional update changes zero rows, we still need to decide which error to return. The adapter checks for a ticket visible to this owner, then returns `not_found` (404) or `conflict` (409). It rolls back without writing an event. That second read only chooses the error message; the conditional `UPDATE` already decided the outcome.

The HTTP code converts those repository results to 200, 404 or 409, and lets unexpected database errors fail the request rather than claiming success. The pool is closed by Fastify `onClose`. We do not make a pool per request. While a client is checked out, `changeStatus()` listens for its `error` event, so a lost connection rejects this one call rather than crashing the process. The [offline tests](./db.test.mjs) check which statements reach the client and that errors trigger a rollback. The [live checker](./check.mjs) shows that PostgreSQL really undoes the update.

The [unsafe candidate](./unsafe-unscoped.mjs) leaves `owner_id` out of both SQL predicates. It can return or change ticket 103 even though the app's trusted owner is 1. Requests for ticket 101 still look fine, so only a test of the forbidden case, followed by a look at the stored row, exposes it.

**Tradeoff:** a transaction holds one pool client while it is active. Keep it brief; do not add unrelated network calls inside it.
