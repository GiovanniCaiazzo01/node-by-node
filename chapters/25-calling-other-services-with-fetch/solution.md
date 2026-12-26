# Explained solution — A bounded, cancelable fetch client

The reference is [client.js](./client.js). Read it after trying the [lab](./lab.md).

First, `ticketUrl()` checks the ID before creating a request. It rejects a base URL with credentials, a path or an unsupported scheme, and builds the route with `encodeURIComponent`. The ID pattern already allows only URL-safe characters, so the encoding changes nothing today. It keeps the code safe if the pattern is later relaxed.

Next, the main function creates a deadline and combines it with the optional caller signal:

```js
const deadline = AbortSignal.timeout(timeoutMs);
const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
const response = await fetch(url, { method: 'GET', signal: combined,
  headers: { Accept: 'application/json' }, redirect: 'error' });
```

The implementation checks `response.ok` rather than treating any received response as success. It cancels a non-2xx response's body without parsing it and keeps the status in `UpstreamError`. It does not retry. Retries add load to an upstream that may already be failing, and they can repeat side effects.

`readSmallJson()` obtains a Web Streams reader and reads chunks until the stream ends. It checks `value.byteLength` *before* keeping each chunk. It cancels unfinished reads and releases the lock in `finally`. Only a fully received, bounded byte sequence becomes text and then JSON. A strict `TextDecoder` prevents invalid UTF-8 from being silently replaced. `validateTicket()` checks the required fields and copies only the accepted ones into the returned object.

In the outer `catch`, recognized `UpstreamError` values pass through unchanged. Other failures are mapped to `timeout` or `canceled` if the corresponding signal has aborted, otherwise to `network`. If both signals have fired by the time the error is handled, the code reports `timeout`.

The mapping drops the original error, which often says why the connection failed. In a real service, pass it as `cause` or log it on the server, and keep it out of the reply to your own client.

Run `npm test` to check the reference or `node check.mjs ./lab-answer.js` for your solution. One test stalls the response body on purpose. A client that times only the `await fetch()` call passes the header test and then hangs on that one.
