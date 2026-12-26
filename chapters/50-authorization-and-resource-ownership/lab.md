# Lab — Make every ticket operation owner-aware

A regular user knows ticket 202's ID but does not own it. Implement a repository with the same interface as [memory.mjs](./memory.mjs). Keep the work in a separate `my-repository.mjs` file in this chapter directory; do **not** edit the reference or deliberately unsafe candidate.

Export `createRepository(seed)` with two asynchronous methods:

- `findVisible(ticketId, actorId, isAdmin)` returns a copy of an accessible ticket or `null`.
- `renameVisible(ticketId, actorId, isAdmin, title)` changes only an accessible ticket and returns a copy, or returns `null` without modifying anything.

Ticket records contain `id`, `ownerId`, `title` and `status`. A user can access only rows with their own `ownerId`; an administrator may access all rows. Do not trust a role or owner ID from the ticket itself as the actor's identity. The caller supplies the already verified actor ID and admin decision. Use a fresh `Map` or array copy per repository instance; do not mutate the input fixture.

Try these cases before consulting the solution: owner 1 reads and renames 101; owner 1 cannot read or rename owner 2's 202; owner 2 still sees their unchanged title after the denied write; admin 9 reads and renames 202; unknown IDs return `null`. Avoid giving a denied write a fake successful result.

Run your candidate and inspect the failures:

```sh
node check.mjs my-repository.mjs
node check.mjs unsafe-unscoped.mjs  # intentionally fails; exit 1
```

The checker also verifies the public service's handling of unauthenticated actors, invalid IDs and titles. Once you have a working implementation, explain: Why is checking ownership during the read insufficient? Why should the database `UPDATE` use both ticket ID and owner ID? Why does `trustedPrincipal()` require its caller to have verified the session first?


## Extension — Apply the same rule to HTTP and SQL

After your in-memory implementation passes, inspect [sql.mjs](./sql.mjs) and [routes.mjs](./routes.mjs), then write a short explanation of how the authenticated user ID and role enter the database operation. For a practice challenge, build your own `my-app.mjs` exporting `buildApp({pool, now})` with the same GET and PATCH endpoints and try it with `node check-http.mjs my-app.mjs` on the disposable PostgreSQL environment.

The checker must observe: 401 without a valid session, even when the body is invalid; 404 and no mutation on a cross-owner read/write; a successful owner update; administrator access; immediate loss of admin privileges after a role downgrade; 400 for invalid input and an unchanged stored ticket after a PATCH with an extra field; expiry after 15 minutes. Do not copy an admin decision from a request header or body, and do not add a second unscoped SQL update after the owner-filtered one. Compare your approach with [the integration explanation](./solution.md) only after attempting the extension.
