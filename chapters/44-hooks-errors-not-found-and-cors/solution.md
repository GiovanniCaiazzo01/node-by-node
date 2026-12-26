# Solution — one request, a few clear boundaries

Compare this explanation with [solution.mjs](./solution.mjs).

## Put shared policy in the right scope

The root instance registers `@fastify/cors`, a root `onSend` response header, and the two fallback handlers. The public health route remains at root. The `/desk` plugin owns an `onRequest` hook that reads the training key. This avoids repeating the check in three route handlers. Because the hook runs before validation, a caller without a key learns nothing about which IDs are well formed.

An early return from `reply.code(401).send(...)` matters. Setting a status without sending a reply would not stop the request.

## Separate three different kinds of failure

A parameter schema rejects `abc` before the ticket handler. That validation error is converted to a short 400 body. A syntactically valid ID that is not present throws a known error with `code: 'TICKET_NOT_FOUND'`; the error handler converts it to the ticket-specific 404. An unmatched URL goes to `setNotFoundHandler`, which returns a route-specific 404 without relying on an exception.

Other thrown errors go to the generic 500 fallback. We log the original error using the request logger and send a fixed message. The `/desk/crash` case demonstrates what would otherwise be leaked, without using an actual database secret.

## Treat CORS as browser permission only

The plugin uses an explicit one-element origin list and allows only GET with the training header. A caller with an untrusted Origin can still receive a server-side 200 if it supplies the training key: the server is not making an access-control decision based on CORS. What matters is that the response carries no permission for that other origin.

The incorrect [unsafe-leaky.mjs](./unsafe-leaky.mjs) reflects arbitrary origins and sends an unexpected error's message as JSON. All its successful responses are identical to the reference, so only tests that send bad requests can tell them apart.

## Why not `onResponse`?

The lab asks why changing an error body there would be too late. By the time `onResponse` runs, the bytes have been sent. It can record a status code, but it cannot take back a leaked payload.
