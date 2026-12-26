# 53. OpenAPI and contract-first thinking

Your support desk now has routes for ordinary ticket owners and administrators. A new colleague asks, “What URL do I call? What must I send? What happens if my session expires?” Source files can answer these questions, but they are scattered across handlers and tests. An **API contract** puts the client-visible answers in one machine-readable description.

In this chapter, you will produce a small **OpenAPI document** for two routes from Chapters 51–52, inspect it, and catch documentation mistakes before a client uses it. You start with a hand-written document, then compare it with one generated from Fastify routes, and finally with real responses.

## 53.1 A contract describes promises, not enforcement

An **operation** is one HTTP method at one path. For example, `GET /tickets/{id}` means “read one ticket by its ID.” The braces describe a path *parameter*: the caller substitutes a real ID.

An OpenAPI document describes paths, operations, request shapes, response shapes and authentication requirements. Tools can use it to display reference documentation or generate typed clients. It does not enforce anything. The session, role and update checks from Chapters 49–52 must still run in the server.

[contract.mjs](./contract.mjs) describes exactly two operations, not the full Support Desk API:

| Operation | Expected result | Important failures |
| --- | --- | --- |
| `GET /tickets/{id}` | 200, public ticket | 400 invalid ID, 401 unauthenticated, 404 missing or other owner |
| `PATCH /admin/tickets/{id}/status` | 200, public admin ticket | 400 invalid transition, 401 unauthenticated, 403 non-admin, 409 stale state |

## 53.2 Read one operation before reading the whole file

Open [contract.mjs](./contract.mjs) and find `getOwnTicket`. Its `operationId` gives the operation a stable, unique name. Client generators often use that name when creating method names. Its `parameters` declares a required positive integer `id`. Its `responses` describes HTTP 200, 400, 401 and 404 separately.

The 200 response points to a **reusable schema** under `components.schemas.Ticket`:

```js
{ $ref: '#/components/schemas/Ticket' }
```

This `$ref` points to another place in the same document. Our public ticket schema lists `id`, `title`, `description` and `status`. It does not list `internalNote` or `ownerId`.

The administrative operation's body requires both `expectedStatus` and `status`. Omitting `expectedStatus` from a generated client type would hide the very concurrency contract Chapter 52 needs. Its documented 409 makes the stale-write failure visible to callers.

## 53.3 Security documentation cannot authenticate anyone

Both operations declare:

```js
security: [{ bearerAuth: [] }]
```

The `bearerAuth` name points to `components.securitySchemes.bearerAuth`, an HTTP Bearer scheme. In our project the bearer value is an opaque session token, not a JSON Web Token (JWT). A documentation UI can now show that authentication is required. The declaration itself checks no token and grants no privileges.

A plausible mistake is to leave the administrator operation's `security` field out while keeping the endpoint description. Readers may then believe they can call it anonymously. Another mistake is to list `internalNote` in the public ticket response. The [unsafe example](./unsafe-undocumented.mjs) demonstrates both documentation failures without weakening the running server.

## 53.4 Generate a document and inspect it

From the chapter directory on Node.js 22 or newer (no install needed):

```sh
node example.mjs
node generate.mjs > openapi.generated.json
node -e "const d=require('./openapi.generated.json'); console.log(d.openapi, Object.keys(d.paths).length)"
node --test audit.test.mjs
node check.mjs contract.mjs
node check.mjs unsafe-undocumented.mjs  # expected failure
```

The example prints the two operation IDs, then `Protected operations: 2`, and finally the four public owner-ticket fields. The JSON command should print `3.0.3 2`.

Here “generate” only prints our hand-written object as JSON. The [audit](./audit.mjs) checks selected Support Desk rules: protected operations must declare a Bearer requirement; public response schemas must not advertise private fields; required errors and the stale-state body must be documented. It knows only our two operations. To check a document against the OpenAPI specification itself, use a real validator.

## 53.5 Where automatic generation and typed clients fit

For a real Fastify API, the official [`@fastify/swagger`](https://github.com/fastify/fastify-swagger) plugin supports *dynamic* generation from route schemas. It must be registered **before routes** so that it can discover them. The API description can then be retrieved via `app.swagger()` after `app.ready()`. Section 53.6 does this for our two operations.

An OpenAPI client generator can turn operation IDs and schema properties into TypeScript types and request helpers. For example, the official [OpenAPI Generator `typescript-fetch`](https://openapi-generator.tech/docs/generators/typescript-fetch/) generator targets Fetch-based clients. Generated types help callers at **compile time**. They cannot tell you that the document is wrong.

**Contract-first** means designing the external promise before the implementation (or before changing it). **Code-first** tools generate descriptions from route schemas. Either workflow can drift: a forgotten schema, unlisted error or changed permission can mislead clients. Compare the document with real HTTP responses, including the error cases, rather than trusting either source alone.

## 53.6 Compare a generated Fastify contract with real HTTP behavior

A hand-written OpenAPI file can be correct while the server has already changed. To expose that difference, [fastify-slice.mjs](./fastify-slice.mjs) registers two actual Fastify routes with runtime JSON Schemas. It reuses the Chapter 51 `getTicket` and Chapter 52 `changeTicketStatus` domain functions, then asks `@fastify/swagger` to discover the route schemas. Tickets and sessions live in memory, so this part needs no database. These are new routes written for the comparison, not the original Chapter 51–52 adapters. The last part of this section checks those.

The generated document is compared with the two promised operations by [compare-fastify.mjs](./compare-fastify.mjs). The comparison follows local schema references and checks operation names, required Bearer documentation, response codes, public fields, and the two required status-change fields. From this chapter directory:

```sh
npm ci --ignore-scripts
node --test audit.test.mjs compare-fastify.test.mjs
node check-fastify.mjs
node check-fastify.mjs --unsafe
```

The normal checker generates the document with `app.swagger()` and sends nine requests through `app.inject()`, covering each documented status at least once. It also checks that no private field escapes. One request has an invalid body and no session, and must get 401: the routes authenticate in `onRequest`, before validation.

The `--unsafe` variant removes the *documented* Bearer requirement from the administrator route but keeps the real check. The expected failure is `changeAdminStatus: missing Bearer requirement`.

### Check the contract against PostgreSQL-backed routes

To compare the same contract with the original routes and SQL adapters, start the disposable [Chapter 29 PostgreSQL service](../29-postgresql-in-a-disposable-local-environment/README.md). From this chapter directory, install the three chapter packages and run the checker:

```sh
npm ci --ignore-scripts
npm ci --prefix ../51-support-desk-crud --ignore-scripts
npm ci --prefix ../52-administrative-workflows --ignore-scripts
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm run test:postgres
```

The checker sends one request for each of the nine documented responses and compares the status and JSON fields with the contract. The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema.

It creates the same temporary schemas as the Chapter 51 and 52 checkers, so do not run them at the same time.

## 53.7 Practice and review

The independent [lab](./lab.md) asks you to complete a copy of [starter.mjs](./starter.mjs) named `answer.mjs` without copying the reference document. Then use the checker and read the [explained solution](./solution.md). Ask yourself: if a client compiles successfully but still receives 403 or 409, which system made the decision?

**Recap:** a contract gives clients one description of paths, data and errors, and makes omissions easy to spot in review. It stays true only if something compares it with the running server.

[Previous chapter](../52-administrative-workflows/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../54-integration-and-negative-case-tests/README.md)

## Further reading

- [OpenAPI 3.0.3 specification](https://spec.openapis.org/oas/v3.0.3): operations, parameters, responses and security schemes.
- [`@fastify/swagger`](https://github.com/fastify/fastify-swagger): generating a document from route schemas.
- [OpenAPI Generator `typescript-fetch`](https://openapi-generator.tech/docs/generators/typescript-fetch/): options for a generated TypeScript client.
- [Fastify Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/): the schemas that do run on the server.

[Verification record](../../docs/verification/53-openapi-and-contract-first-thinking.md)
