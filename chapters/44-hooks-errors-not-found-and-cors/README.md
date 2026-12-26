# 44. Hooks, errors, not-found and CORS

A support-desk route works for a valid ticket, but what happens before it runs, and what should a caller see when something fails? Fastify provides **hooks** for shared request behavior and separate handlers for errors and missing routes.

Our example API is in memory and guarded by a fixed request key. Real authentication starts in Chapter 48.

## 44.1 See the lifecycle before changing it

A **hook** is a function Fastify calls at a named stage of a request. `onRequest` runs early; `preHandler` runs before a matched route's handler; `onSend` runs before its response is sent. The full sequence for a matched route looks like this:

```mermaid
flowchart LR
  A["onRequest"] --> B["Parse body"]
  B --> C["Validate schemas"]
  C --> D["preHandler"]
  D --> E["Handler"]
  E --> F["Serialize"]
  F --> G["onSend"]
  G --> H["onResponse"]
  C -->|"invalid"| X["Error handler"]
  E -->|"throws"| X
  X --> F
```

There are a few more hooks (`preParsing`, `preValidation`, `preSerialization`), but these are the ones you will use most.

Open [example.mjs](./example.mjs). The route and hooks append labels to an array. The `onSend` hook returns the response payload unchanged. [example-run.mjs](./example-run.mjs) makes exactly one injected request and prints the order:

```sh
cd chapters/44-hooks-errors-not-found-and-cors
npm ci
npm run example
```

Expected output:

```text
response: 200 {"ok":true}
order: onRequest > preHandler > handler > onSend
```

A hook can cut the sequence short by sending a response, in which case the handler never runs. `onResponse` runs after the response has gone, so it suits logging and metrics but cannot change the body. Write a hook either as an `async` function or with the `done` callback; Fastify 5 refuses to register an `async` hook that also takes `done`.

## 44.2 Share a rule only where it belongs

In [solution.mjs](./solution.mjs), the `/desk` plugin registers an `onRequest` hook. It checks the `x-training-key` header before any ticket route does work:

```js
desk.addHook('onRequest', async (request, reply) => {
  if (request.headers['x-training-key'] !== 'lab-only-key') {
    return reply.code(401).send({ error: 'Training key required' });
  }
});
```

Returning the reply stops normal handling of that request.

The choice of `onRequest` matters. A `preHandler` runs after body parsing and schema validation. With the check there, a caller without a key who requests `/desk/tickets/abc` would get a 400 about the ID instead of a 401, and the server would parse a stranger's request body before rejecting it. Use `onRequest` when the check needs only headers, and `preHandler` when it needs validated parameters or the parsed body.

The public `/health` route is outside this plugin, so it does not inherit the gate. This follows the encapsulation model from [Chapter 42](../42-plugins-encapsulation-and-dependencies/README.md). The `onSend` hook on the root adds a harmless `x-chapter: 44` response header to every response.

## 44.3 Missing data is different from a missing route

Our API distinguishes `GET /desk/tickets/999` from `GET /unknown`:

- The **route exists**, but ticket 999 does not: the handler raises a known `TICKET_NOT_FOUND` error, and `setErrorHandler` returns `404 {"error":"Ticket not found"}`.
- **No route matches** `/unknown`: `setNotFoundHandler` returns `404 {"error":"Route not found"}`.

Both have status 404, but they mean different things. An unmatched route is not an exception, so it never reaches `setErrorHandler`. Schema validation errors do; they carry a `validation` property, which our handler turns into a short 400 response.

## 44.4 Unexpected failures should not explain the internals

Fastify's default error response includes `error.message`. If that error came from a database driver, the message may name tables, hosts or constraints. The `/desk/crash` route throws a fake diagnostic to make this visible. Our error handler logs unexpected errors and replies only with:

```json
{"error":"Internal Server Error"}
```

The lab app sets `logger: false` to keep test output clean, so you will not see that log line unless you turn the logger on.

The handler recognizes our own `TICKET_NOT_FOUND` code before it reaches that fallback.

This API has only GET routes. Once you accept bodies, Fastify also raises its own client errors, such as `FST_ERR_CTP_INVALID_JSON_BODY` (400) and `FST_ERR_CTP_BODY_TOO_LARGE` (413). The fallback above would report both as 500. Check `error.code` for the ones you expect and answer with a fixed message and the right status. Do not simply echo the message of every error whose status is below 500, because libraries set that field too.

## 44.5 CORS is a browser boundary, not an API lock

**Cross-Origin Resource Sharing (CORS)** tells browsers whether JavaScript on one origin may read a response from another origin. An *origin* combines scheme, host and port. It does not authenticate anyone, and `curl` or another server ignores it completely.

We register the [`@fastify/cors` plugin](https://github.com/fastify/fastify-cors) before our routes. Our policy allows browser scripts from `https://desk.example.test` to make `GET` requests with our custom header. Because of that header, the browser first sends an `OPTIONS` **preflight** request that names the intended method and headers. The plugin answers it. If the answer does not permit the origin, the browser never sends the real request.

```js
app.register(cors, {
  origin: ['https://desk.example.test'],
  methods: ['GET'],
  allowedHeaders: ['x-training-key']
});
```

Do not set `origin: true`, which reflects whatever origin asks. Combined with `credentials: true`, it can let any website read a logged-in user's data. A simple request from a denied origin still reaches your handler and gets a `200`; the browser just refuses to show the response to the script. The [incorrect candidate](./unsafe-leaky.mjs) reflects every origin and returns raw failure messages.

## 44.6 Practice: finish one consistent request boundary

Read the [lab](./lab.md), then implement the routes in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. It must expose a public health route, protect the ticket group with a hook, distinguish malformed IDs from missing tickets and unknown routes, hide unexpected errors, and allow exactly one browser origin in the CORS policy.

```sh
npm test                     # reference solution
npm run test:starter         # unchanged starter should fail behavior assertions
npm run test:unsafe          # deliberate error/CORS mistakes should fail
node check.mjs ./answer.mjs   # your completed implementation
```

Compare your attempt with the [explained solution](./solution.md) and [executable solution](./solution.mjs).

**Remember:** hooks share lifecycle behavior; `setErrorHandler` handles thrown errors; `setNotFoundHandler` handles unmatched routes; CORS governs browser reads. Reject unauthenticated requests as early as the information allows.

[Previous chapter](../43-runtime-schemas-and-typescript-boundaries/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../45-configuration-startup-and-graceful-shutdown/README.md)

## Further reading

- [Lifecycle](https://fastify.dev/docs/latest/Reference/Lifecycle/) and [Hooks](https://fastify.dev/docs/latest/Reference/Hooks/): every stage and what a hook may do there.
- [Errors](https://fastify.dev/docs/latest/Reference/Errors/): how Fastify handles thrown errors, and its list of error codes.
- [setErrorHandler and setNotFoundHandler](https://fastify.dev/docs/latest/Reference/Server/): scope and options.
- [@fastify/cors](https://github.com/fastify/fastify-cors) options, and [MDN on CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) for the browser side.

[Verification record](../../docs/verification/44-hooks-errors-not-found-and-cors.md)
