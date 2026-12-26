# 25. Calling other services with fetch

Your support-desk API needs to read a ticket from another service. A successful network connection is not the same as a successful HTTP response, and a successful HTTP response is not proof that its JSON is trustworthy. How can we fetch a small record without waiting forever or accepting unlimited response data?

Node.js has a built-in `fetch()` function. It sends an HTTP request and returns a promise for a **Response** object with a status, headers and body. [Chapter 24](../24-streaming-request-bodies-and-json-limits/README.md) limited the bytes coming into our server. Here we apply the same care to the bytes we ask for.

## 25.1 A fulfilled fetch may still be an HTTP failure

Consider this short request. It checks the status, but it has no deadline and no limit on the body:

```js
const response = await fetch('http://127.0.0.1:3000/tickets/T-42');
if (!response.ok) throw new Error(`HTTP ${response.status}`);
```

`fetch()` fulfills when it receives an HTTP response, even if the status is `404` or `503`. `response.ok` is `true` only for statuses 200–299. A DNS or connection error rejects the promise instead. An API should not report both as a missing ticket.

The [example](./example.js) starts a local HTTP server and calls it twice. The first GET returns a ticket. The second returns `503`, and our client reports that status.

## 25.2 Bound the entire wait, including the body

`AbortSignal.timeout(500)` creates a cancellation signal that fires after 500 ms. We pass it to `fetch`. If a caller also gives us a signal, `AbortSignal.any([callerSignal, deadline])` stops the fetch when either one fires. [Chapter 10](../10-cancellation-and-bounded-concurrency/README.md) introduced these signals.

The deadline must cover the body as well as the headers. `fetch()` fulfills as soon as the headers arrive, while the server may still be sending the body slowly. A timer that you clear after `await fetch()` would leave the rest of the read outside your budget.

```mermaid
sequenceDiagram
  participant C as Client
  participant U as Upstream
  Note over C: deadline starts
  C->>U: GET /tickets/T-42
  U-->>C: status and headers
  Note over C: await fetch() fulfills here
  U-->>C: body chunk
  U-->>C: last body chunk
  Note over C: deadline must last until here
```

Our client gives each failure a `kind`: `http` (with `status`), `network`, `timeout`, `canceled`, `too_large` or `invalid_data`. The names are ours, and so are the 500 ms and 512-byte defaults. Choose real budgets from what the upstream normally needs.

A timeout stops our waiting. It does not undo work the upstream has already done.

## 25.3 Do not trust a successful body

Open the [client implementation](./client.js). After a 2xx response, the client checks the `Content-Type` header, then uses `response.body.getReader()` to read chunks. It adds each chunk's byte length to a running total. If the total exceeds `maxBytes`, it stops reading and cancels the reader. Only a complete body within the limit is decoded as strict UTF-8 and parsed.

`response.json()` is shorter, but it reads the whole body into memory with no size limit. Use it when you trust the upstream to keep responses small.

Even valid JSON is not automatically a valid ticket. We require `{ id, title, status }`, a matching requested ID and one of three status values. A well-formed `200` response containing `[]`, HTML, or a different ID is an upstream **data-contract** error. The client keeps only the fields it has checked.

The base URL must come from your own configuration, never from a user. If callers can choose the destination, they can make your server send requests to internal addresses it can reach and they cannot. That attack is **server-side request forgery** (SSRF). Our client refuses paths, embedded credentials and non-HTTP schemes, and `redirect: 'error'` stops an upstream from sending it elsewhere. Those checks catch configuration mistakes. They do not make a user-supplied URL safe.

## 25.4 Run, fail and practice

Run the commands below from this directory. If Node.js uses an environment proxy, first [exclude the loopback exercise hosts](../../README.md#loopback-and-http-proxies).

```sh
npm start
npm test
```

Expected output:

```text
{ id: 'T-42', title: 'Café login', status: 'open' }
Upstream failure: http, HTTP 503
```

The checker makes real local HTTP requests, including stalled headers, stalled bodies, split UTF-8 and redirects.

Implement the [lab](./lab.md) in a copy of [starter.js](./starter.js). Run `node check.mjs ./lab-answer.js` to check that copy, then compare it with the [explained solution](./solution.md).

**Recap:** check `response.ok`, because `fetch` does not reject on a 503. Keep the deadline running until the body has been read. Limit the bytes and check the shape before you trust the data.

[Previous chapter](../24-streaming-request-bodies-and-json-limits/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../26-sockets-keep-alive-and-network-failure/README.md)

## Further reading

- [Using the Fetch API with Undici in Node.js](https://nodejs.org/learn/getting-started/fetch): a short official guide.
- [Node.js globals](https://nodejs.org/api/globals.html#class-abortsignal): `AbortSignal.timeout()` and `AbortSignal.any()`.
- [MDN: Response.ok](https://developer.mozilla.org/en-US/docs/Web/API/Response/ok): why a 404 does not reject.
- [MDN: ReadableStreamDefaultReader.read()](https://developer.mozilla.org/en-US/docs/Web/API/ReadableStreamDefaultReader/read): reading a body in chunks.
- [OWASP: SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html): what a user-supplied destination would require.

[Verification record](../../docs/verification/25-calling-other-services-with-fetch.md)
