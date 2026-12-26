# Explained solution — Scope the operation itself

Open [memory.mjs](./memory.mjs) after trying the lab. It copies the seed data into a private `Map`. The shared `allowed()` predicate has one responsibility: check whether the row exists and whether the actor is its owner or a verified administrator.

`findVisible()` checks that predicate **before returning the record**. `renameVisible()` checks it **before modifying the record**. Both return copies, so a caller cannot change internal state simply by editing a returned object. A missing or unauthorized ticket yields `null` for either operation. That lets the service map both outcomes to `not_found` without disclosing other people's ticket IDs.

In [policy.mjs](./policy.mjs), authentication is assumed to have happened earlier. `trustedPrincipal()` only validates the shape and allowed role vocabulary of data **supplied by a trusted session lookup**; calling it with arbitrary HTTP input would defeat this design. The two service functions reject missing actors and invalid input, delegate ownership enforcement to their repository, and select only public response fields.

The [unsafe-unscoped.mjs](./unsafe-unscoped.mjs) forwards every read and write as `isAdmin=true`. The negative checker catches the first cross-owner read. An API that checked only the status code of a rename could overlook the same flaw, so the checker also verifies the other owner's title after a denied operation.

A PostgreSQL implementation needs two parameterized variants: owner-scoped `WHERE id = $1 AND owner_id = $2` for regular users and `WHERE id = $1` for explicitly authorized administrators. Use `RETURNING` to observe which row was actually updated. Do **not** perform an unscoped update after a separate read-only authorization check. PostgreSQL Row-Level Security can add a second line of defense inside the database. This course does not configure it.

Run:

```sh
node example.mjs
node --test policy.test.mjs
node check.mjs memory.mjs
node check.mjs unsafe-unscoped.mjs
```

The last command should fail for a cross-owner read.

## Integration solution — Trust the session, then scope the SQL

[sql.mjs](./sql.mjs) is the executable PostgreSQL reference. Its `findActiveSession()` joins a digest to the current account row and checks the expiry. This matters when an administrator loses their role: we do not accept an old role provided by the client, and the account lookup is repeated on the next request.

The [Fastify route adapter](./routes.mjs) runs that lookup in an `onRequest` hook for both GET and PATCH, before Fastify parses a body. The shared `policy.mjs` service receives the resulting trusted principal; it never receives a user ID or an administrator flag from the request body. The SQL adapter chooses the owner-filtered statement for a `user` and a distinct broader statement for a verified `admin`. Both SQL variants are parameterized, and both writes use `RETURNING` so a missing or forbidden ticket produces the same `not_found` outcome without a read-then-unrestricted-write race.

The separate [fixture schema](./schema.sql) and [guarded checker](./check-http.mjs) use real database sessions, ownership rows and injected HTTP requests. The [negative candidate](./unsafe-client-role.mjs) keeps valid sessions but forces admin scope in the repository, so the checker rejects it on the first cross-owner read. The checker also covers a role downgrade and confirms that a denied write left the row unchanged. The offline [SQL tests](./sql.test.mjs) and [route tests](./routes.test.mjs) inspect the generated statements and handler decisions without a database.
