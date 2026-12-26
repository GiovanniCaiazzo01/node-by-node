# Explained solution — Make the API promise explicit

The [reference contract](./contract.mjs) is one solution to the independent lab. It uses OpenAPI `paths` to group operations by URL and method. Each operation has a distinct `operationId`; this gives clients a stable name but does not execute the handler.

For `GET /tickets/{id}`, the parameter is marked `in: 'path'` and `required: true`. The integer constraint tells documentation and generator tools what the client should send. The server must still validate the actual path value. The public `Ticket` response lists only the four owner-visible fields, and `404` covers either a missing record or one the caller cannot access. That mapping is a privacy choice taught in Chapter 51.

For the administrator PATCH, the body `$ref` points to `StatusChange`. Both `expectedStatus` and `status` are required because Chapter 52 performs a conditional update, not an unconditional assignment. Documenting `409` matters: a typed client must be prepared for another administrator changing the ticket first. The `403` describes a valid session with insufficient privileges; the `401` describes a missing or invalid session. A document can describe these failures but does not cause them.

The shared `bearerAuth` scheme describes the Authorization header. It does not establish that a token is valid or that the bearer is an administrator. Those checks remain in the Chapter 49–52 runtime code. Likewise, the public schema does not itself sanitize every response; real output serialization and handler tests must match it.

Use `node check.mjs contract.mjs` to run the small local policy audit, and `node generate.mjs > openapi.generated.json` to emit an inspectable JSON document. The checker verifies only the rules in [audit.mjs](./audit.mjs). An OpenAPI validator would check the document against the specification, and the follow-on below compares it with real routes.

## Follow-on explanation: route schemas and the real response

The plugin must register before the routes so it can observe their schemas. The Fastify slice derives its public response/body shapes from the same contract as the original exercise, but it produces a second description with `app.swagger()`. [compare-fastify.mjs](./compare-fastify.mjs) checks whether the two descriptions still agree about the fields and statuses that matter here. The checker then uses `app.inject()` to exercise responses; documented status codes alone cannot prove the handler returns them.

The fixture reuses `getTicket` and `changeTicketStatus` to retain the owner and state-transition decisions. It sets `removeAdditional: false`, so an undeclared body field gets 400, as `additionalProperties: false` promises. The unsafe variant removes a Bearer declaration from the admin schema, not the actual permission check; the drift comparison should reject it for misleading documentation.
