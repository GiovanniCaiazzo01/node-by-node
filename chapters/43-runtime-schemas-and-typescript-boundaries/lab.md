# Lab — an HTTP contract that runs

A client sends `POST /tickets` with JSON `{ "title": "Email issue" }`. Build a Fastify application that rejects malformed drafts and sends only public ticket fields. Copy [starter.mjs](./starter.mjs) to `answer.mjs`. Do not open the [solution](./solution.md) until you have a working attempt.

Your `buildApp()` factory must provide:

1. `POST /tickets`: validate a JSON body with a `title` string of length **3–80**. For valid input, return status **201**, a `Location: /tickets/101` header for the first ticket, and JSON `{ "id": 101, "title": "Email issue", "status": "open" }`.
2. Keep the actual stored ticket private to the server. It may include `ownerId` and `internalNote`, but neither field may be serialized into an HTTP 201 or 200 response. Use a **response schema**, not only careful manual picking.
3. `GET /tickets/:id`: reject an ID containing letters with **400**, return **404** for a well-formed missing ID, and return a public ticket with **200** for an existing ID.
4. Invalid POST bodies (missing title, too-short title, numeric title) must return **400** and create nothing. A new `buildApp()` call starts with an empty list.

Use Fastify v5 **full JSON Schema objects** for `body`, `params` and successful `response` cases. Configure Ajv with `coerceTypes: false` to reject numeric titles rather than converting them to strings. You can import [schemas.mjs](./schemas.mjs).

From this chapter directory, create the answer file before editing.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
```

After `npm ci`, check your attempt with `node check.mjs ./answer.mjs`. `npm test` checks the reference implementation, and `npm run test:unsafe` checks a wrong one that should fail.

As you work, think about what would happen if you typed `request.body as TicketDraft` in TypeScript without a body schema.
