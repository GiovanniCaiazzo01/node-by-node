# Solution — validate first, then serialize

Read [solution.mjs](./solution.mjs) after completing the [lab](./lab.md). This implementation stores tickets inside `buildApp()` so test instances start independently. The handler does not inspect each bad title manually: Fastify validates the **body schema before calling the handler**. A rejected POST therefore does not increment the ID.

The `201` response schema contains only `id`, `title` and `status`. The stored ticket also has `ownerId` and `internalNote`, but Fastify serializes the successful response using the public schema. The `200` GET uses the same schema. The full record is still in memory, so a log line in the handler could leak what the response does not.

The ID in a URL is text. The `params` schema checks a positive decimal string of at most 10 characters; after validation, the handler converts it with `Number(...)` and looks up the ticket. A well-formed ID that does not exist is a **404**, not a malformed-request **400**. The empty list belongs to the app instance, so a second `buildApp()` does not inherit the first instance's tickets.

The unsafe version omits both schema boundaries: it can accept missing titles and send an internal staff note. Fastify's default Ajv settings can coerce types or remove extra fields. Here `coerceTypes: false` rejects a number instead of turning it into a string. We leave the default `removeAdditional` behavior unchanged, so `additionalProperties: false` does not guarantee 400 for extra input fields.

Writing `request.body as TicketDraft` without a body schema would compile and then store whatever the client sent. [types-example.mts](./types-example.mts) shows the same mistake with `JSON.parse`.
