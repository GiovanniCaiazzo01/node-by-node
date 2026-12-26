# Solution — One handler, one clear response path

Compare your work with [solution.mjs](./solution.mjs) after trying the [lab](./lab.md).

`buildApp()` creates `tickets` and `nextId` inside the function, not at module scope. This matters because every new instance should have independent training data. A shared global array would let one test affect the next.

For GET, `request.params.id` is a string. A strict decimal-digit check rejects `/tickets/abc` and `/tickets/0`. `Number.isSafeInteger` also prevents losing precision when a huge decimal string becomes a JavaScript number. Syntax errors produce **400**; a valid ID not found in `tickets` produces **404**. The successful handler returns the ticket object and Fastify serializes it as JSON.

For POST, we check that `request.body` is an object but not an array and that `title` is text. We trim the text, then check the resulting length. We allocate the next ID **only after** validation, so a rejected request does not use up an ID. A successful creation uses `reply.code(201).header('Location', ...).send(ticket)`. Because our handler is `async`, `return reply...send(...)` keeps the response path explicit.

Compare [unsafe-always-200.mjs](./unsafe-always-200.mjs). Its GET handler ignores `:id`; a happy-path-only test would not notice that it returns the wrong ticket. Its POST handler skips title checks and returns `200` instead of `201`.
