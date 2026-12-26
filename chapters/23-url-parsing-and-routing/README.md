# 23. URL parsing and routing

A client requests `/tickets/T-42?view=full`. Our Chapter 22 server treats that whole string as a path and returns 404, even though ticket `T-42` exists. How can a server tell **which resource** a client wants and **which options** the client supplied?

The part before the `?` is the **pathname**. The part after it is the **query string**. A **router** maps the pathname and HTTP method to code. It can also read an identifier from the path and check the query options. We keep using native Node.js and the response rules from Chapters [21](../21-http-requests-and-responses/README.md) and [22](../22-a-native-http-server/README.md).

## 23.1 Separate the pathname from the query

`request.url` is a string containing the HTTP request target. It is not already a `URL` instance. For an ordinary origin-form request, we can parse it with a fixed base:

```js
const url = new URL('/tickets?status=open', 'http://example.invalid');
console.log(url.pathname);                  // /tickets
console.log(url.searchParams.get('status')); // open
```

`URL` needs an absolute URL or a base, and the request target is only a path. The base here is a fixed placeholder, not the server's address. Do not build it from the client's `Host` header, which the client controls.

`URLSearchParams` decodes query keys and values, so `st%61tus=open` supplies the same key as `status=open`.

Match routes against the pathname, never the whole request target. A query string changes the target but not the route.

## 23.2 Match a route and extract one path parameter

Our tiny router recognizes three shapes:

| Route | Meaning |
| --- | --- |
| `/health` | Reuse Chapter 21's bodyless `204` reply. |
| `/tickets` | List ticket IDs; optionally filter with `?status=open` or `?status=resolved`. |
| `/tickets/:id` | Look up one ticket using a path parameter (`:id`). |

The colon in `/tickets/:id` is notation, not a character the client sends. For `/tickets/T-42`, the identifier is `T-42`. We decode each path segment once, then require `T-` followed by 1–6 decimal digits. A well-shaped ID can still belong to no ticket: in this example only `T-42` exists.

The router also decides what an error means:

```mermaid
flowchart TD
  A["Request target and method"] --> B{"Target well formed?"}
  B -- no --> E400["400"]
  B -- yes --> C{"Known route shape?"}
  C -- no --> E404["404"]
  C -- yes --> D{"GET or HEAD?"}
  D -- no --> E405["405 plus Allow"]
  D -- yes --> Q{"Query options allowed?"}
  Q -- no --> E400
  Q -- yes --> OK["Look up the resource: 200, 204 or 404"]
```

The order matters. `POST /missing` is a `404`, not a `405`, because there is no such route to allow methods on. Rejecting unknown query options with `400` is our choice; many APIs ignore them instead. So `/tickets/T-42?view=full` now reaches the right route and gets a clear `400`, not a misleading `404`.

## 23.3 Parsing is not the same as validating

A URL parser splits a string into parts. It does not know which parts your application accepts. For example, `searchParams.get('status')` returns the first value even if the client sent `?status=open&status=resolved`. We check `getAll()` and reject duplicates, so two parts of the application cannot act on different values.

The parser can also rewrite the path before you see it:

```js
const base = 'http://example.invalid';
console.log(new URL('/tickets/%2e%2e/health', base).pathname); // /health
console.log(new URL('//evil.test/tickets', base).host);        // evil.test
```

The first target looks like it is under `/tickets` but becomes `/health`. In the second, a double slash turns the first segment into a host name. If a proxy applies access rules to the raw path and your router matches the rewritten one, the two can disagree about which route was requested.

Our router therefore matches the raw path, decoded one segment at a time. It rejects invalid percent escapes, encoded slashes, dot segments and targets that begin with `//`. It uses `URL` only for the query. It accepts only **origin-form** targets, the usual `/path?query` form, and not the absolute URLs that clients send to forward proxies.

## 23.4 Run it over a real HTTP connection

Open [router.js](./router.js). `planRoute({ method, target })` parses the target, selects a route and returns a planned response, all in memory. `createRouterServer()` sends that plan using `node:http`. Ticket details and health responses come from Chapter 21's [`planTicketReply()`](../21-http-requests-and-responses/solution.js).

From this chapter directory:

```sh
npm start
npm test
```

The example prints:

```text
GET /tickets/T-42?view=full -> 400; body: {"error":"invalid request target"}
GET /tickets?status=open -> 200; body: {"ids":["T-42"]}
GET /tickets?status=resolved -> 200; body: {"ids":[]}
GET /tickets?status=closed -> 400; body: {"error":"invalid request target"}
```

Try the [lab](./lab.md) in a copy of [starter.js](./starter.js), then compare it with the [explained solution](./solution.md).

Matching a route says nothing about whether this caller may read the ticket. Authorization comes much later. Next, Chapter 24 reads request bodies while limiting their size and handling client disconnects.

[Previous chapter](../22-a-native-http-server/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../24-streaming-request-bodies-and-json-limits/README.md)

## Further reading

- [Node.js URL API](https://nodejs.org/api/url.html): `new URL()`, `pathname` and `searchParams`.
- [Node.js HTTP API](https://nodejs.org/api/http.html#messageurl): what `request.url` contains.
- [MDN: URLSearchParams](https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams): decoding and repeated parameters.
- [RFC 9110, section 15.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5): the meaning of 400, 404 and 405.

[Verification record](../../docs/verification/23-url-parsing-and-routing.md)
