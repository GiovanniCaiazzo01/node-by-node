# Lab — Document the existing ticket contract

A teammate needs to implement a client without guessing which errors to handle. Build the OpenAPI 3.0.3 document in `answer.mjs`, a copy of [starter.mjs](./starter.mjs). Work from the behavior described in [Chapter 51](../51-support-desk-crud/README.md) and [Chapter 52](../52-administrative-workflows/README.md), not from the reference contract.

Your document needs these two operations:

1. `GET /tickets/{id}` with unique `operationId: getOwnTicket`, a required positive integer `id` path parameter, an HTTP bearer requirement, and described 200, 400, 401 and 404 responses. The 200 JSON response uses `#/components/schemas/Ticket`.
2. `PATCH /admin/tickets/{id}/status` with unique `operationId: changeAdminStatus`, the same bearer and path rules, a **required** JSON body referencing `#/components/schemas/StatusChange`, and described 200, 400, 401, 403 and 409 responses. The 200 JSON response uses `#/components/schemas/AdminTicket`.

Define the reusable `Error`, `Ticket`, `AdminTicket`, and `StatusChange` schemas. Public `Ticket` contains only `id`, `title`, `description`, `status`; `AdminTicket` additionally includes `ownerId`. Require all listed public fields and reject additional properties. `StatusChange` requires `expectedStatus` **and** `status`, restricts `status` to `open`, `in_progress`, `resolved`, and rejects additional properties. Keep `internalNote` private. Document the HTTP bearer security scheme in `components.securitySchemes`.

From this directory run:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
# Edit answer.mjs, then run the checks.
node check.mjs ./answer.mjs
node check.mjs starter.mjs  # expected failure
node --test audit.test.mjs
node check.mjs unsafe-undocumented.mjs
```

Your completed answer should exit **0** with `PASS: documented endpoints, bearer requirements and safe response shapes`. The deliberately unsafe document should exit **1** for missing bearer documentation and a leaked private field. The checker imports candidate JavaScript, so use only your own or trusted code.

Before opening the solution, explain why the PATCH request needs `expectedStatus`, why 401 and 403 are different, and why a generated TypeScript client cannot enforce the 403.

## Follow-on: inspect the generated server contract

After the first exercise, run `npm ci --ignore-scripts` to install Fastify and its Swagger plugin. Open [fastify-slice.mjs](./fastify-slice.mjs). Identify where the owner read and administrator status-change routes declare their runtime schemas. Write down which check is performed by each of: Fastify's schema validator, the Chapter 51–52 domain functions, and the documentation comparison.

Run `node check-fastify.mjs`. Then run `node check-fastify.mjs --unsafe`. The second command deliberately drops only the admin route's documentation of Bearer authentication. Explain why this **must** be reported even though the handler still rejects a non-admin principal.
