# Explained solution — One request, one deadline, optional reuse

The full implementation is [client.js](./client.js). Your [lab](./lab.md) answer may structure the listeners differently.

## Let the caller own the pool

The function requires an `http.Agent`. It does not create a fresh one for each call. A caller can reuse the same agent across multiple requests and call `agent.destroy()` when the work is finished. If the function created its own agent, every call would open a new connection.

## Read reuse from the request

`request.reusedSocket` belongs to the outgoing request. We read it after headers arrive, then return it only after the whole body succeeds. The server may close a socket even when the agent wanted to reuse it. A test verifies that `Connection: close` leads to a new connection on the next request.

## Watch for a complete response

The response's `data` callback counts raw bytes. A total above `maxBytes` leads to `too_large` and destroys the request. On `end`, we check `response.complete` and decode the concatenated bytes using a fatal `TextDecoder`. A broken socket during the body can emit `close` or `error` on the response, so we listen to both. The request itself also has error/close handlers for failures before the response exists.

The `settled` flag is important. A timed-out request can later emit an error caused by `destroy()`, and a failed response can emit more than one lifecycle event. The promise should report only the first outcome. `finish()` also clears the deadline timer, so completed requests do not leave a pending timer running.

## Bound the total wait, not just idle gaps

```js
timer = setTimeout(() => {
  finish(new ProbeError('timeout', 'HTTP request exceeded its deadline'));
  req.destroy();
}, timeoutMs);
```

This is an elapsed-time budget started for each request, including any wait for a free socket. A stalled response body is therefore bounded too. `request.setTimeout()` only reports inactivity and does not abort the request. The 300 ms default suits loopback tests; real networks usually need more.

For a non-200 status, the reference destroys the request instead of reading an error body of unknown size. The cost is that this connection cannot be reused. A client that sees many small error replies may prefer to drain them, up to a limit, and keep the connection.

Run `npm test` for the reference, or `node check.mjs ./lab-answer.js` for your own answer.
