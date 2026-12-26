# Lab — Route ticket requests

The Chapter 22 server recognized only exact URL strings. Write a router in which a query string does not hide the route and a path segment can identify a ticket. Work from [starter.js](./starter.js); keep the reference [router.js](./router.js) closed until you have tried the exercise.

Implement **two named exports** in `lab-answer.js`:

1. `planRoute({ method, target })` accepts nonempty strings. Throw `TypeError` for incorrect input types or empty values. Return `{ status, headers, body }` for a validly shaped request object.
2. `createRouterServer()` returns a fresh, **not-yet-listening** `node:http` server. The listener calls `planRoute()` using `request.method` and `request.url`, then sends the returned status, headers and body.

## Response contract

- `/health`: GET/HEAD return Chapter 21's `204` reply; no body, `Content-Type` or `Content-Length`.
- `/tickets`: GET/HEAD return JSON `{ "ids": [...] }`. With no filter, or `status=open`, the IDs are `["T-42"]`. With `status=resolved`, the IDs are `[]`. Only one `status` key is allowed. Reject unexpected, duplicate or invalid query options with `400` JSON `{ "error": "invalid request target" }`.
- `/tickets/:id`: decode the ID once. A valid ID is `T-` followed by 1–6 digits. `T-42` exists and returns the Chapter 21 ticket response; other valid IDs return `404`. No query options are supported here.
- A missing route returns `404` JSON `{ "error": "not found" }`. A known route with another method returns `405` JSON `{ "error": "method not allowed" }` plus `Allow: GET, HEAD`.
- Require origin-form targets beginning with one `/`; reject `#`, backslashes, controls, malformed percent escapes, decoded separators or dot segments with `400`. Reject query options on `/health`.
- For all JSON replies include `Content-Type: application/json; charset=utf-8`, a UTF-8 `Content-Length` representing the GET body, and `Cache-Control: no-store`. HEAD sends no body even for errors. Keep the 204 representation metadata absent.

Use `new URL(target, 'http://example.invalid')` for query parsing, `searchParams.getAll()` for duplicate checks, and `decodeURIComponent()` on each raw path segment so malformed encodings do not silently match. Reuse [`planTicketReply()`](../21-http-requests-and-responses/solution.js) rather than duplicating the detail/health response contract. The dataset for the list is a single ticket with ID `T-42` and status `open`.

## Run

```sh
cd chapters/23-url-parsing-and-routing
test -e lab-answer.js || cp starter.js lab-answer.js
# Complete lab-answer.js without changing starter.js.
CHECK_TARGET=./lab-answer.js npm test
npm test
```

The checker exercises pure decisions and real loopback HTTP on an OS-assigned port. Most tests should fail against the unfinished starter. Remove `lab-answer.js` after the exercise. Only set `CHECK_TARGET` to code you trust, because the checker imports it.

**Think about:** Why is an unknown path `404` but a known path with `POST` `405`? Why does a URL parser not validate your query contract? Why is accepting `..` before checking for normalization risky?
