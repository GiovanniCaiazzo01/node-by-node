# 27. Trust boundaries and HTTP security

Your support-desk server now accepts real HTTP requests. But a caller can send a misleading `Origin` header, thousands of header bytes, or a request that looks almost like one you meant to allow. What should the server trust, and which protections belong to the HTTP parser, your application, or the browser?

[Chapter 24](../24-streaming-request-bodies-and-json-limits/README.md) limited request bodies. Here we limit the request headers and decide when a browser may read a response from another origin. For each rule, we ask who enforces it and what happens when it is missing. Authentication comes later in the book.

## 27.1 An HTTP header is input, not proof

A client controls much of an HTTP request: the URL, method, body, and many headers. Parsing makes the request understandable; it does not make its values trustworthy. For example, `Origin: https://desk.example` describes the origin of a browser request, but an HTTP client outside a browser can send that text too.

An **origin** is a scheme, hostname and port (when non-default), such as `https://desk.example`. We keep an **allowlist**: the exact origins the server recognizes. Compare the whole string. A check such as `origin.startsWith('https://desk.example')` would also accept `https://desk.example.evil.test`. The literal value `null` is an origin too, sent by sandboxed pages among others, and it should not be on your list.

## 27.2 CORS is a browser rule, not login

**Cross-Origin Resource Sharing (CORS)** is a way for a server to tell browsers which other origins may read its responses. A browser normally restricts scripts from reading cross-origin responses. For a permitted origin, our API sends:

```http
Access-Control-Allow-Origin: https://desk.example
Vary: Origin
```

`Vary: Origin` tells HTTP caches that the response headers depend on the request's Origin.

For an unknown origin, our demo still returns `200` and the same public ticket JSON, but omits `Access-Control-Allow-Origin`. The browser then refuses to show the response to the script. The request still reached the server and the handler still ran, and a command-line client can read the reply as usual.

**So CORS is not authentication or authorization, and it does not prevent cross-site request forgery (CSRF).** A private ticket endpoint must still authenticate the user and check who owns the ticket.

Why not copy the incoming Origin into the response? That would let any origin opt itself in.

We also reject repeated `Origin` fields. Node.js joins them into one comma-separated string in `request.headers.origin`, and for some other headers it silently keeps only the first. `request.rawHeaders` shows what was actually sent.

## 27.3 A preflight asks before some requests

Before some cross-origin requests, browsers send an **OPTIONS preflight**. It describes the method and the custom headers the script wants to use. Our server permits a `GET /tickets` with the custom `X-Client-Label` header from the trusted origin:

```http
OPTIONS /tickets HTTP/1.1
Origin: https://desk.example
Access-Control-Request-Method: GET
Access-Control-Request-Headers: x-client-label
```

The server answers `204 No Content` with `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods: GET`, and `Access-Control-Allow-Headers: X-Client-Label`. A `204` has no response body or Content-Length. A different origin, method or header gets `403` without CORS permission.

```mermaid
sequenceDiagram
  participant J as Page script
  participant B as Browser
  participant S as Server
  J->>B: fetch with X-Client-Label
  B->>S: OPTIONS /tickets (preflight)
  S-->>B: 204 with CORS permission
  B->>S: GET /tickets
  S-->>B: 200 with Access-Control-Allow-Origin
  B-->>J: response becomes readable
```

We leave out `Access-Control-Allow-Credentials`, so browsers will not expose responses to requests sent with cookies. Any client can skip the preflight, so the handler for the real request must do its own checks. Our tests verify the headers the server sends, not a browser's behavior.

## 27.4 Bound parsing work before your handler

In [solution.js](./solution.js), `createServer` receives these options:

```js
createServer({
  maxHeaderSize: 1024,
  headersTimeout: 10_000,
  requestTimeout: 10_000,
  connectionsCheckingInterval: 1_000,
}, handler);
```

`maxHeaderSize` limits the size of the request headers. By default, Node.js answers an overflow with **431 Request Header Fields Too Large** before your handler runs.

The two timeouts limit how long a client may take to send its headers and its whole request. This is the answer to the client that sends one byte per minute. Node.js checks for expired connections only every `connectionsCheckingInterval` milliseconds, so enforcement is approximate.

These values are far below the Node.js defaults: 16 KiB of headers, 60 seconds for headers and 300 seconds for the request. Do not copy the 1024-byte limit into a real service. Browser requests with cookies often exceed it.

Header and body limits are separate budgets, so you still need Chapter 24's body limit.

## 27.5 Response headers are another boundary

Every response from our handler carries a few instructions for browsers and caches:

- `X-Content-Type-Options: nosniff` tells browsers to respect the declared media type instead of guessing another.
- `Cache-Control: no-store` asks caches not to keep the response.
- `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` matters if a browser ever displays the response as a page: it may load nothing and may not be framed.

These are requests to well-behaved clients. They do not encrypt data or restrict who can call the API.

Unknown paths return `404`. Unsupported methods on `/tickets` return `405` with `Allow: GET, HEAD, OPTIONS`. `HEAD` carries the same metadata as `GET` but no response body. Error responses from the handler carry the same security headers.

## Run and explore

From this chapter directory, run:

```sh
npm start
npm test
```

The [example](./example.js) sends two requests with different Origin values and a valid preflight:

```text
https://desk.example: HTTP 200; allow-origin: https://desk.example
https://stranger.example: HTTP 200; allow-origin: none
Preflight: HTTP 204; allow-methods: GET
```

Node.js `fetch()` does not enforce the browser's same-origin policy, so the example can read the response for the unknown origin. The [checker](./check.mjs) also sends raw HTTP over TCP to test duplicate Origin fields and a header overflow.

Now complete the [lab](./lab.md) from [starter.js](./starter.js), then read the [explained solution](./solution.md).

**Recap:** each rule in this chapter has a different enforcer.

| Rule | Enforced by |
| --- | --- |
| Header size, header and request timeouts | The Node.js HTTP server |
| Origin allowlist, duplicate headers, routes and methods | Your handler |
| Whether a script may read the response, `nosniff`, CSP | The browser |

[Previous chapter](../26-sockets-keep-alive-and-network-failure/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../28-testing-the-native-server/README.md)

## Further reading

- [Node.js HTTP: `createServer()` options](https://nodejs.org/api/http.html#httpcreateserveroptions-requestlistener): `maxHeaderSize` and the timeouts.
- [Node.js security best practices](https://nodejs.org/learn/getting-started/security-best-practices): slow requests and other server threats.
- [MDN: CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS): simple requests, preflights and credentials.
- [MDN: X-Content-Type-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options) and [Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control).

[Verification record](../../docs/verification/27-trust-boundaries-and-http-security.md)
