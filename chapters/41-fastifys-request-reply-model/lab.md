# Lab — Handle a ticket request and reply correctly

Build a small, **in-memory** Fastify app. No PostgreSQL, login or external service is used. Work in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Try it before opening [solution.mjs](./solution.mjs).

`buildApp()` must return a new Fastify instance, with a new ticket list every time it is called. Begin with `{ id: 101, title: 'Printer not working' }` and the next available ID `102`.

## Tasks

1. Implement `GET /tickets/:id`. If the ID is not a **positive, safe integer written in decimal digits**, return status `400` and `{ "error": "Invalid ticket id" }`. If the integer does not exist, return `404` and `{ "error": "Ticket not found" }`. Otherwise return the ticket as JSON with status `200`.
2. Implement `POST /tickets`. Accept a JSON object with a `title` string. Trim whitespace; reject a missing, non-string, empty or longer-than-80-character trimmed title with `400`. Do not allocate an ID on rejection.
3. For a valid title, append `{ id: nextId, title: trimmedTitle }`, increment the ID, return **201** and the created ticket as JSON, and set `Location` to `/tickets/<id>`.
4. Keep the list and counter inside `buildApp()` so a second instance starts with only ticket 101. Use `request.params`, `request.body`, return values and `reply` rather than raw Node.js response writes.

The response's exact error message for invalid POST bodies is not prescribed; its **status** is. Chapter 43 replaces these manual checks with schemas.

## Check your answer

After `npm ci` in this directory:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs solution.mjs
node check.mjs unsafe-always-200.mjs
```

Your finished answer and the reference should pass. The intentionally unsafe candidate should fail **because a response violates a test**, not because a dependency or database is unavailable. The checker verifies: existing ticket and JSON content type, invalid or missing IDs, invalid titles, successful creation with `Location`, reading the new ticket, unknown routes, and independent app state. It does **not** test real sockets, ownership authorization, schema validation or persistence.

Only run code you trust: the checker imports and executes the provided candidate module. Compare your work with the [explained solution](./solution.md) after attempting it.
