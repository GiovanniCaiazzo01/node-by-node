# Lab — Read a ticket from a second service

The Support Desk API needs a small HTTP client for a trusted companion service. Implement `fetchTicket(baseUrl, ticketId, options)`.

If Node.js uses an environment proxy, first [exclude the loopback exercise hosts](../../README.md#loopback-and-http-proxies). Start from a copy of [starter.js](./starter.js):

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js, then run:
node check.mjs ./lab-answer.js
```

The checker imports and executes the file you provide. Run only code you trust. `npm test` checks the reference [`client.js`](./client.js), not your unfinished answer.

## Contract

Export `UpstreamError extends Error` with `kind` and optional `status`, and an async `fetchTicket(baseUrl, ticketId, options = {})`.

The trusted `baseUrl` must be a plain `http:` or `https:` service **origin**, with `/` as pathname and no query, hash or credentials. `ticketId` must be `T-` followed by 1–6 decimal digits, beginning with 1–9. Make a `GET` to `/tickets/<id>` with `Accept: application/json`. Reject redirects instead of following them.

Supported options are an optional caller `AbortSignal`, `timeoutMs` (default 500; safe integer 1–30,000), and `maxBytes` (default 512; safe integer 1–8,192). Invalid inputs must fail before making a request. Compose caller cancellation with `AbortSignal.timeout`, and use the result for both headers and response body.

On a non-2xx HTTP response, reject with `UpstreamError('http', ..., status)`. Distinguish transport failure (`network`), elapsed deadline (`timeout`), caller cancellation (`canceled`), excess response bytes (`too_large`), and invalid content/JSON/ticket shape (`invalid_data`). Do not retry. Consume and release or cancel the response body as appropriate.

Accept `application/json` with optional `charset=utf-8`. Stream the body, count bytes as received, and reject as soon as the limit is exceeded. Decode complete bytes with strict UTF-8, then `JSON.parse`. Require exactly the fields `{ id, title, status }`: the ID equals the requested ID, the title is nonblank and at most 80 JavaScript string code units, and status is `open`, `in_progress`, or `resolved`. Return the validated object.

## Checks and reflection

The [checker](./check.mjs) runs loopback HTTP/1.1 cases, including stalled headers and bodies, fragmented UTF-8, cancellation and redirects. It does not connect to the public internet.

After passing, answer: why can `await fetch()` succeed for a 503? Why must the deadline apply to reading the body? Why should an API not let user input choose its upstream origin? Compare with the [explained solution](./solution.md).
