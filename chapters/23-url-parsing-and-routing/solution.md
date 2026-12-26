# Explained solution — Parse first, route second

Compare your lab answer with [router.js](./router.js) after attempting the [lab](./lab.md). Routing is separate from the HTTP adapter, so most of it can be tested without a socket.

`planRoute()` first distinguishes programmer mistakes (non-string or empty method/target, which throw `TypeError`) from bad client input (a malformed request target, which gets a 400 response). It requires a target beginning with one `/` because this small server implements only origin-form HTTP targets. The fixed base for `new URL()` only makes relative parsing possible; it does not read a client's `Host` header.

The raw pathname is split at `?`, then each segment is decoded using `decodeURIComponent()`. That decoding can throw for invalid UTF-8 or an incomplete percent escape. Rejecting decoded slashes and `.`/`..` segments prevents hidden path boundaries or normalization from changing what a route match means. The code then recognizes `/health`, `/tickets` and `/tickets/:id`. The identifier format is a small explicit contract, not a rule supplied by Node.js.

Next the router distinguishes a missing route (404) from an unsupported method on an existing route (405 with `Allow`). For recognized GET/HEAD routes it validates query keys. `searchParams.getAll('status').length > 1` catches a duplicate `status`, while the key allow-list catches unknown options. The only status values here are `open` and `resolved`; this is enough to demonstrate filtering on a single in-memory ticket.

`jsonReply()` serializes once, computes `Content-Length` with `Buffer.byteLength()`, and suppresses only the transmitted body for HEAD. For the `/health` and `/tickets/:id` responses, the implementation calls Chapter 21's `planTicketReply()` so HEAD and 204 semantics stay consistent. `createRouterServer()` then uses `writeHead()` and `end()` for each incoming HTTP request. It does not choose the listening port; that stays with [example.js](./example.js) and the checker.

To verify:

```sh
npm start
npm test
CHECK_TARGET=./router.js npm test
CHECK_TARGET=./starter.js npm test  # Expected to fail, because starter is unfinished.
```

This solution rejects some targets that other HTTP servers may accept. It does not parse request bodies, authenticate callers, enforce global URL-size limits, or safely accept arbitrary Unicode ticket identifiers. A successful route match says nothing about whether a particular user may read a ticket.
