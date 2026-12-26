# Lab — one predictable boundary for the Support Desk

Work in a copy of [starter.mjs](./starter.mjs) named `answer.mjs` before opening the [solution](./solution.md). The goal is not to build login. It is to put lifecycle behavior, error meaning and browser-origin policy in the right places.

Export `buildApp()`, returning a **new** Fastify instance each time. Add the following behavior:

1. `GET /health` returns `200 {"ok":true}` without a training key. A root `onSend` hook adds `x-chapter: 44` to its response.
2. All `/desk` ticket routes require the request header `x-training-key: lab-only-key`. Missing or incorrect values return `401 {"error":"Training key required"}` **before** parameters are validated or the route handler runs, so `/desk/tickets/abc` without a key is a 401, not a 400. Use one plugin-scoped `onRequest` hook, not copy-pasted checks in each handler.
3. With the training key, `GET /desk/tickets` returns `200 {"tickets":[{"id":7,"title":"Example outage"}]}`. `GET /desk/tickets/7` returns that one ticket. A malformed ID such as `abc` gets `400 {"error":"Invalid request"}` (use a route-parameter JSON Schema); a missing numeric ID such as `999` gets `404 {"error":"Ticket not found"}`.
4. `GET /desk/crash` throws an `Error` with fake internal diagnostic text. A root `setErrorHandler` logs that failure and returns **only** `500 {"error":"Internal Server Error"}`. Recognize the known missing-ticket code and validation errors separately.
5. `GET /missing` returns `404 {"error":"Route not found"}` from `setNotFoundHandler`. A missing route is not the same as a missing ticket.
6. Register `@fastify/cors`. Browser origin `https://desk.example.test` may preflight a GET using `x-training-key`. Do not allow all origins, reflect an arbitrary origin or enable credentials. A GET with key and `Origin: https://other.example.test` may still return 200, but its CORS response must **not** authorize that origin.

From this chapter directory, create the answer file before editing.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
```

Run `npm ci` with Node.js 22+ first, then `node check.mjs ./answer.mjs`. The copied starter should initially fail a behavior assertion. If Fastify cannot be imported, install the dependencies before checking the behavior.

After your implementation passes, read [solution.md](./solution.md) to compare the placement of each behavior, not just the exact source code. Ask yourself why changing an error body in `onResponse` would be too late.
