# 50. Authorization and resource ownership

A user signs in successfully and receives a valid session token. They request ticket 202, which belongs to someone else. Should the server return the ticket just because the login was valid?

**Authentication** answers *who is making this request?* **Authorization** answers *may this person perform this particular action on this particular record?* Chapter 49 answered the first question. This chapter answers the second.

## 50.1 The actor, the action and the record

Our support desk has two roles for now: a `user` may read and rename their own tickets; an `admin` may read and rename any ticket. Neither Fastify nor PostgreSQL knows these rules; we have to write them.

An **actor** (sometimes called a *principal*) is the user identified by a verified server-side session. Once authentication has succeeded, look up their ID and role using trusted server-side data. Never build an actor from `request.body.ownerId`, `request.query.role`, or a client-supplied header.

Open [policy.mjs](./policy.mjs). `trustedPrincipal()` takes an account record that the caller has already authenticated. It rejects unknown roles and invalid IDs, but it cannot tell where the record came from. `readTicket()` and `renameTicket()` take this actor as a separate argument. An invalid or missing actor is denied before repository access.

The response policy is:

| Situation | Service result | HTTP status |
| --- | --- | --- |
| Missing authenticated actor | `unauthenticated` | 401 |
| Invalid ticket ID or title | `invalid` | 400 |
| Ticket missing **or owned by somebody else** | `not_found` | 404 |
| Allowed read or rename | `ok` | 200 |

Returning 404 for another user's ticket hides which IDs exist. Some APIs return 403 instead. Whichever you choose, use it consistently: a mix of 403 and 404 leaks the very fact you meant to hide.

## 50.2 Put ownership in the data operation

A fragile implementation fetches a ticket by ID, checks `ownerId` in JavaScript, then performs a second, unrestricted `UPDATE`. It creates a second path that can forget the check, and the record may change between operations.

For a regular user, an update in PostgreSQL should constrain both the target and the actor in **one statement**:

```sql
UPDATE tickets
SET title = $3
WHERE id = $1 AND owner_id = $2
RETURNING id, title, status;
```

Here `$1` is the requested ticket ID, `$2` is the authenticated actor's ID and `$3` is the validated new title. An administrator gets a separate statement without the owner filter. If no row comes back, nothing accessible matched. PostgreSQL does not treat that as an error, so the code must check for it.

Our runnable [memory.mjs](./memory.mjs) implements the same *observable contract* without a database: `findVisible(id, actorId, isAdmin)` and `renameVisible(id, actorId, isAdmin, title)` both enforce the actor's scope. The check belongs inside each data operation. A safe read does not make an unsafe write safe.

## 50.3 Watch an ownership failure

From this directory, run:

```sh
node example.mjs
node --test policy.test.mjs
node check.mjs memory.mjs
node check.mjs unsafe-unscoped.mjs
```

The demonstration prints `ok`, `not_found`, `ok`, `not_found` for those four actions in order. The reference checker should exit zero. The last command is expected to exit **1**: [unsafe-unscoped.mjs](./unsafe-unscoped.mjs) deliberately ignores the caller and reads as an administrator. The checker imports candidate code into its own process, so run only code you trust.

The service also selects public response fields (`id`, `title`, `status`) rather than spreading a database row into an HTTP response. Field selection and authorization are separate controls: omitting a secret field from a response does not prevent an unauthorized read or write.

## 50.4 Practice

Complete the independent [lab](./lab.md) before opening the [explained solution](./solution.md). Preserve the distinction between a verified actor and client input. Verify a denied rename leaves the other owner's original title unchanged. Describe why an administrator's broader permissions must be granted by the server rather than by a URL parameter.

## 50.5 Bring the session and role into Fastify

The earlier in-memory example let us study the permission rule without SQL. Now [sql.mjs](./sql.mjs) implements the same repository contract with PostgreSQL. Its two user statements place `owner_id = $2` inside the read or write query. The administrator statements omit that filter, and the application picks them only when the account row says `admin`. An UPDATE with no matching row returns `null`.

[Routes](./routes.mjs) use Chapter 49's `currentUser()` to parse a Bearer token, hash it, check the stored session digest and expiry, and then look up the account role. That role comes from a database row on each request, never from a token claim or an `X-User-Role` header. If an administrator is changed to `user`, their next request already has fewer permissions.

The routes authenticate in an `onRequest` hook, the first step of Fastify's lifecycle. A stranger is refused with 401 before the server parses or validates their body. A `preHandler` hook would run too late: an anonymous request with an invalid body would get 400, after the server had already done the work.

Two endpoints express the policy:

- `GET /tickets/:id` reads an accessible ticket and returns only `id`, `title` and `status`.
- `PATCH /tickets/:id/title` accepts a body with only `title` and renames only an accessible ticket. An extra field triggers **400** before the rename runs.

The path must hold a positive integer, and the database column sets the upper bound. PostgreSQL's four-byte `integer` ends at 2,147,483,647. JavaScript's `Number.isSafeInteger()` accepts larger values, and letting one through would turn client input into a database error. The routes and the service therefore reject `2147483648` with 400. The maximum value itself is valid input and gives 404 when no such ticket is visible. PostgreSQL `bigint` columns need a different rule, because node-postgres returns them as strings.

The PATCH schema sets `additionalProperties: false`. By default, Fastify silently strips extra properties from such a body and carries on. The app sets `removeAdditional: false`, so validation rejects the whole request instead.

This chapter has its own [schema](./schema.sql) with accounts, sessions and tickets. The [integration checker](./check-http.mjs) creates sessions directly with Chapter 49's token issuer, so it tests authorization without going through password login.

You can check the SQL parameters and route-handler decisions without installing dependencies:

```sh
npm run test:offline
```

`npm run test:auth` needs Fastify but no database; it checks that anonymous requests are refused before validation. The other checks use the disposable PostgreSQL 18 instance from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md):

```sh
npm ci
npm run test:auth
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm run test:unsafe  # expected failure: a cross-owner read
```

The [unsafe HTTP candidate](./unsafe-client-role.mjs) treats every logged-in user as an administrator inside the data adapter. If you work in a scratch copy, keep the Chapter 48 and 49 directories next to this one, because the code imports from them.

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema.

**Recap:** login identifies an actor. Permission depends on the actor, action and resource. Apply the owner filter to both reads and writes, and deny unknown actors and roles.

[Previous chapter](../49-login-sessions-and-tokens/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../51-support-desk-crud/README.md)

## Further reading

- [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html): least privilege, deny by default, check every request.
- [Fastify Lifecycle](https://fastify.dev/docs/latest/Reference/Lifecycle/): the order of `onRequest`, parsing, validation and `preHandler`.
- [Fastify validator defaults](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#validator-compiler): `removeAdditional` and `coerceTypes`.
- [PostgreSQL 18 UPDATE](https://www.postgresql.org/docs/18/sql-update.html): conditions and `RETURNING`.
- [PostgreSQL 18 numeric types](https://www.postgresql.org/docs/18/datatype-numeric.html): the `integer` range.

[Verification record](../../docs/verification/50-authorization-and-resource-ownership.md)
