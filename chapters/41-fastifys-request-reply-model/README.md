# 41. Fastify's request/reply model

Our native HTTP server had to match paths, parse requests and decide when to send a response. What changes when we use a framework? Fastify handles the HTTP plumbing, but we still decide what each request means and which response is correct.

In this chapter we build a tiny support-desk example in memory. The database and login come in later chapters.

## 41.1 A route connects a method and a path to a handler

A **route** is an HTTP method and URL pattern, such as `GET /tickets/:id`. A **handler** is the function Fastify calls for a matching request. `:id` is a **route parameter**, a value taken from that part of the URL.

Open [example.mjs](./example.mjs):

```js
const app = Fastify({ logger: false });
app.get('/tickets/:id', async (request, reply) => {
  // ...
});
```

`request` is Fastify's view of the incoming request. It provides `request.params` for path parameters, `request.query` for query-string data, and `request.body` for a parsed body when one is present and supported. Underneath, `request.raw` is still Node.js's incoming HTTP object.

`reply` represents the outgoing response. `reply.code(404)` sets a status and `reply.send(...)` sends a body. Underneath, `reply.raw` is Node.js's outgoing response object. Prefer the Fastify objects: writing to `reply.raw` skips serialization, hooks and error handling.

Our example knows only ticket 101. The ID comes from the URL **as a string**, even when it looks numeric. We accept positive safe integers and distinguish two different problems:

- `GET /tickets/abc` → **400**, invalid ID syntax.
- `GET /tickets/999` → **404**, valid ID but no matching ticket.

Declaring `:id` does not check anything; the handler does. [Chapter 43](../43-runtime-schemas-and-typescript-boundaries/README.md) moves such checks into schemas.

## 41.2 Returning a value versus sending a reply

An `async` handler may **return an object**. Fastify sends that object as JSON, normally with status `200`:

```js
return { id: 101, title: 'Printer not working' };
```

When we need a different status, use the reply object:

```js
return reply.code(404).send({ error: 'Ticket not found' });
```

Notice the `return` in front of `reply`. Without it, the function would carry on past the error branch and could try to send a second response.

If you must send later from a callback, end the async handler with `return reply`. That tells Fastify to wait for your `reply.send()` instead of treating the handler as finished.

## 41.3 Separate the app from the listening socket

`buildExampleApp()` returns a new Fastify instance with its route registered. It does **not** open a port. This makes it easy to test, reuse and close.

The [example runner](./example-run.mjs) uses `app.inject(...)` to make a synthetic HTTP request **through Fastify's routing and response logic without binding a network socket**. Most Fastify tests are written this way.

From this directory, with Node.js 22+ and npm access:

```sh
npm ci
npm run example
```

Expected responses (formatted here as status and JSON):

```text
/tickets/101: 200 {"id":101,"title":"Printer not working"}
/tickets/999: 404 {"error":"Ticket not found"}
/tickets/abc: 400 {"error":"Invalid ticket id"}
```

To listen on the loopback interface instead:

```sh
npm start
# In another terminal:
curl -i http://127.0.0.1:3000/tickets/101
```

[demo.mjs](./demo.mjs) calls `app.listen({ host: '127.0.0.1', port: 3000 })`. If port 3000 is in use, stop the other program or change the port. `Ctrl+C` stops the server; [Chapter 45](../45-configuration-startup-and-graceful-shutdown/README.md) covers graceful shutdown.

## 41.4 Practice: read a ticket, then create one

The [lab](./lab.md) asks you to create `answer.mjs` from [starter.mjs](./starter.mjs) and implement `GET /tickets/:id` and `POST /tickets`. Each app instance needs its own list, and a ticket is created only after its title has been checked.

```sh
npm test                     # check the explained reference solution
npm run test:starter         # expected failure for the unchanged starter
npm run test:unsafe          # expected to fail for incorrect routing/validation
node check.mjs ./answer.mjs   # check your answer
```

The [checker](./check.mjs) sends its requests with `inject`. If every file fails with an import error, run `npm ci` first.

Compare your attempt with the [explained solution](./solution.md) and [executable answer](./solution.mjs). The [intentionally incorrect version](./unsafe-always-200.mjs) returns the same ticket for any ID and accepts a missing title; it shows why testing only `GET /tickets/101` is insufficient.

## 41.5 What Fastify does not decide for us

The framework provides routing, parsers, lifecycle features and response handling. It does not know who owns a ticket, which users can read it, whether a write needs a transaction, or how many requests to admit under overload. Those stay in application code.

The next chapters add them one at a time: plugins (42), schemas (43), hooks and errors (44), SQL (47) and access control (48–50).

[Previous chapter](../40-schema-migrations-and-recovery/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../42-plugins-encapsulation-and-dependencies/README.md)

## Further reading

- [Routes](https://fastify.dev/docs/latest/Reference/Routes/): route options and the rules for async handlers.
- [Request](https://fastify.dev/docs/latest/Reference/Request/) and [Reply](https://fastify.dev/docs/latest/Reference/Reply/): every property and method used here.
- [Testing](https://fastify.dev/docs/latest/Guides/Testing/): `inject()` and how to structure an app for tests.

[Verification record](../../docs/verification/41-fastifys-request-reply-model.md)
