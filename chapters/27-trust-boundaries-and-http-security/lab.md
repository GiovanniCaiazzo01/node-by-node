# Lab — Decide what an HTTP client may ask a browser to read

Implement `createSecurityServer()` in [starter.js](./starter.js). Your function must return a **not-yet-listening** `node:http` server. The checker will listen on loopback port `0` and close it after each case. Do not change the checker or import [solution.js](./solution.js) into your starter.

## The public demonstration resource

Serve exactly one resource, `/tickets`, with the JSON array `[ { "id": "T-42", "title": "Café access" } ]` (without the spaces added here for readability). `GET` returns the JSON; `HEAD` returns the same status and content metadata but no body. Use `Buffer.byteLength()` for the content length. `/private` and other paths return a JSON `404`. Other methods on `/tickets` return JSON `405` and an `Allow: GET, HEAD, OPTIONS` header.

This is public data. The Origin check does not stop other HTTP clients from reading it.

## Response policy

For every application response, send `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and `Vary: Origin` (the preflight has a longer Vary below). JSON responses use `Content-Type: application/json; charset=utf-8` with their exact byte length.

Only an exact `Origin: https://desk.example` adds `Access-Control-Allow-Origin: https://desk.example`. An absent, changed, suffix-matched, or `null` origin does not. Do not set `Access-Control-Allow-Credentials` or a wildcard. An untrusted Origin on a normal GET still gets the public data with status 200; the browser enforces the reading restriction.

For `OPTIONS /tickets`, recognize a **preflight**: require the trusted Origin, `Access-Control-Request-Method: GET`, and optional `Access-Control-Request-Headers` containing only `x-client-label` (case-insensitive). Respond `204` with no body/Content-Length, `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods: GET`, `Access-Control-Allow-Headers: X-Client-Label`, and `Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers`. Reject an untrusted, missing, or unsupported preflight with JSON `403` and no CORS permission. Reject duplicate `Origin` or preflight request fields with JSON `400` and no CORS permission. Inspect `request.rawHeaders` to catch duplicates.

## Parser resource budget

Configure the server with `maxHeaderSize: 1024`, `headersTimeout: 10000`, `requestTimeout: 10000`, and `connectionsCheckingInterval: 1000`. Do not add a custom `clientError` listener: Node's default handling already produces the 431 response for oversized headers.

## Check your work

From this directory:

```sh
node --check starter.js
node check.mjs ./starter.js
```

Expect failures until you implement the lab.

Read [solution.md](./solution.md) only after trying the implementation. In a paragraph of your own, explain why a successful request with an untrusted Origin does not mean that the CORS policy is broken, and why the same policy would not be enough for private tickets.
