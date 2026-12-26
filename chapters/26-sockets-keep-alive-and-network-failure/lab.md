# Lab — Make a connection-aware ticket probe

The Support Desk service makes repeated calls to a trusted local ticket endpoint. Implement one HTTP/1.1 request that can reuse a connection from the caller's agent and handles broken sockets correctly.

Make a copy of [starter.js](./starter.js):

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js in your editor.
node check.mjs ./lab-answer.js
```

The checker imports the code you provide. Run only code you trust. `npm test` uses the working reference [client.js](./client.js).

## Contract

Export `ProbeError extends Error` with a `kind` string and optional `status` number. Export `probeTicket(port, options = {})`. Invalid options must throw **synchronously**, before making a network connection. Otherwise, return a Promise.

The options must include `agent`, an instance of `node:http`'s `Agent`. The caller owns this agent and must call `agent.destroy()` after its requests finish. Validate `port` as a safe integer from 1 through 65535. Validate `timeoutMs` as a safe integer from 1 through 30,000 (default 300) and `maxBytes` from 1 through 8,192 (default 256). Reject null, arrays and other invalid options.

Send one `GET` using `node:http` to **host `127.0.0.1`**, the given port, fixed path `/tickets/T-42`, and header `Accept: text/plain`. Do not follow redirects or retry.

When a `200` response is **fully** received, decode its bounded body as strict UTF-8 and resolve `{ status: 200, body, reusedSocket }`. The final property comes from `ClientRequest.reusedSocket`. Count raw bytes before retaining chunks. Decode only after completion. Handle response-body chunks arriving across character boundaries.

On other status codes, reject with `ProbeError('http', ..., status)`. If the socket fails **before headers**, reject with `network`. If it breaks **during the response**, reject with `incomplete`. If total elapsed time exceeds `timeoutMs`, reject with `timeout` and destroy the request. If the body exceeds `maxBytes`, reject with `too_large` and destroy the request. If UTF-8 decoding fails, reject with `invalid_data`. A pending request must settle **once**, with the timer cleaned up on every result.

## Try and explain

The checker opens real local HTTP connections. It tests reuse and deliberate non-reuse, `Connection: close`, status `503`, connection refusal, a cut-off response, exact byte boundaries and invalid UTF-8. It checks the deadline while a request waits for a socket, waits for headers or reads a stalled body. The unfinished starter is expected to fail.

After your solution passes, explain: why does `request.reusedSocket` not always become true with `keepAlive: true`? Why does a `request.setTimeout()` listener not establish a total deadline? When should an application avoid retrying a failed request? Then read the [explained solution](./solution.md).
